import "server-only";
import { getRoutes, type apiContext } from "./data";
import { refreshableRoute, computeClaim, plausibleRoute, type Job, type Route } from "./engine";
import { estimateLegs } from "./runsheet";
import { hasTomTom, lessExact, tomtomLegs, weekdayOf, type Accuracy } from "./tomtom";
import { supabaseAdmin } from "./supabase/admin";

type Ctx = NonNullable<Awaited<ReturnType<typeof apiContext>>>;

/** Legs with no saved route get real road km and traffic minutes from TomTom (at the company's traffic time, on
 *  the work date's weekday), or a Claude estimate if TomTom isn't set up or can't find the address. Legs that
 *  already have a TomTom or estimated time are looked up fresh first. Either way the result is saved to the
 *  company's route list, so the claim (and the office) can see exactly which time was used. Returns how many
 *  were added. */
export async function fillMissingRoutes(ctx: Ctx, jobs: Job[], workDate?: string): Promise<number> {
  const day = weekdayOf(workDate);
  const saved = await getRoutes(ctx.supabase, ctx.company.id);
  const routes = saved.map(r => r.route);
  const yard = { suburb: ctx.profile.yard_suburb.trim(), address: ctx.profile.yard_address.trim() };
  // First: every leg with a TomTom (or estimated) time gets TomTom's latest traffic for this weekday.
  await refreshTomTom(ctx, jobs, yard, saved, day).catch(e => console.error("refresh failed", e));
  const claim = computeClaim(jobs, yard, routes, ctx.company.rules);
  // Legs with no route, plus same-suburb hops still on the stand-in time, plus legs borrowing another street's time.
  const need = claim.legs.filter(l => l.mins == null || l.guessed || l.check);
  if (!need.length) return 0;
  const isYard = (a?: string) => !!a && a === yard.address;
  const addr = (a: string | undefined, place: string) => isYard(a) ? `the yard at ${yard.address}` : `${a || place}, VIC`;
  // Saved by street address (the yard end by its suburb), so the time only ever applies to these sites.
  // Same-suburb hops count both ways.
  const todo = need.map(l => ({
    from: l.fromKey ?? l.from, to: l.toKey ?? l.to, twoWay: !!l.local,
    fromAddress: addr(l.fromAddress, l.from), toAddress: addr(l.toAddress, l.to),
  }));
  // TomTom first. Anything it couldn't do (no key, unknown address) falls back to a Claude estimate.
  const plain = (a: string | undefined, place: string) => a || place;
  const tt = hasTomTom()
    ? await tomtomLegs(need.map(l => ({ fromAddress: plain(l.fromAddress, l.from), toAddress: plain(l.toAddress, l.to), fromYard: isYard(l.fromAddress), toYard: isYard(l.toAddress) })), ctx.company.rules.trafficTime, day)
        .catch(e => { console.error("tomtom failed", e); return need.map(() => null); })
    : need.map(() => null);
  // Never save a leg that can't be a real drive (e.g. 3,700 km): try the next way instead.
  const rules = ctx.company.rules;
  tt.forEach((t, i) => { if (t && !plausibleRoute(t, rules)) { console.warn("tomtom leg rejected", todo[i], t); tt[i] = null; } });
  const rest = todo.filter((_, i) => !tt[i]);
  const ai = rest.length ? await estimateLegs(rest, routes) : [];
  let k = 0;
  const est = todo.map((_, i) => tt[i] ? { ...tt[i]!, source: "tomtom" } : (ai[k++] ? { ...ai[k - 1], source: "estimated", accuracy: "exact" } : null));
  const rows = todo.flatMap((l, i) => {
    const e = est[i];
    return e && e.peakMins > 0 && plausibleRoute(e, rules)
      ? [{ company_id: ctx.company.id, from_place: l.from, to_place: l.to, two_way: l.twoWay, km: Math.max(1, Math.round(e.km)), peak_mins: Math.round(e.peakMins), source: e.source, accuracy: e.accuracy, created_by: ctx.user.id }]
      : [];
  });
  if (!rows.length) return 0;
  // Older databases: before fix-13 SQL there's no accuracy column; before fix-10 only "estimated" is allowed.
  // Try the full row first, then step down, so a missing SQL step never stops a claim.
  const bare = rows.map(r => { const c: Record<string, unknown> = { ...r }; delete c.accuracy; return c; });
  const tries = [rows, bare, bare.map(r => ({ ...r, source: "estimated" }))];
  let error: { message: string } | null = null;
  for (const t of tries) {
    ({ error } = await ctx.supabase.from("routes").insert(t));
    if (!error || !/accuracy|check|policy|row-level|column|schema cache/i.test(error.message)) break;
  }
  if (error) throw new Error("Couldn't save the new routes: " + error.message);
  return rows.length;
}

/** Every leg on this run sheet whose saved time came from TomTom (or a Claude estimate) is looked up fresh, at the
 *  company's traffic time on the work date's weekday, and the new km and time are saved over the old ones. Agreed
 *  and hand-added routes are never touched, and a leg query (a crash or a jam) never changes a saved time.
 *  A fresh lookup that finds an address less exactly than before (e.g. a map hiccup) is ignored.
 *  Updates `saved` in place so the claim uses the new time straight away. */
async function refreshTomTom(ctx: Ctx, jobs: Job[], yard: { suburb: string; address: string }, saved: Awaited<ReturnType<typeof getRoutes>>, day: string) {
  if (!hasTomTom() || ctx.company.is_demo) return 0;
  const routes = saved.map(r => r.route);
  const claim = computeClaim(jobs, yard, routes, ctx.company.rules);
  const seen = new Set<Route>();
  const todo = claim.legs.flatMap(l => {
    const r = refreshableRoute(routes, l);
    if (!r || seen.has(r)) return [];
    seen.add(r);
    return [{ leg: l, route: r, row: saved.find(s => s.route === r)! }];
  });
  if (!todo.length) return 0;
  // Routes can only be changed by an admin, so this uses the server key, limited to this company's own rows.
  const admin = supabaseAdmin();
  if (!admin) return 0;
  const isYard = (a?: string) => !!a && a === yard.address;
  const found = await tomtomLegs(todo.map(({ leg: l }) => ({
    fromAddress: l.fromAddress || l.from, toAddress: l.toAddress || l.to, fromYard: isYard(l.fromAddress), toYard: isYard(l.toAddress),
  })), ctx.company.rules.trafficTime, day);
  let n = 0;
  for (const [i, t] of found.entries()) {
    const { route, row } = todo[i];
    if (!t || !plausibleRoute(t, ctx.company.rules)) continue;
    if (route.source === "tomtom" && lessExact(t.accuracy, route.accuracy as Accuracy)) continue;
    const km = Math.max(1, Math.round(t.km)), peakMins = Math.round(t.peakMins);
    if (km === route.km && peakMins === route.peakMins && t.accuracy === route.accuracy && route.source === "tomtom") continue;
    const { error } = await admin.from("routes").update({ km, peak_mins: peakMins, accuracy: t.accuracy, source: "tomtom" })
      .eq("id", row.id).eq("company_id", ctx.company.id).in("source", ["tomtom", "estimated"]);
    if (error) { console.error("refresh save failed", error.message); continue; }
    Object.assign(route, { km, peakMins, accuracy: t.accuracy, source: "tomtom" });
    Object.assign(row, { accuracy: t.accuracy, source: "tomtom" });
    n++;
  }
  return n;
}
