import "server-only";
import { getRoutes, type apiContext } from "./data";
import { computeClaim, plausibleRoute, type Job } from "./engine";
import { estimateLegs } from "./runsheet";
import { hasTomTom, tomtomLegs } from "./tomtom";

type Ctx = NonNullable<Awaited<ReturnType<typeof apiContext>>>;

/** Legs with no saved route get real road km and traffic minutes from TomTom (at the company's traffic time),
 *  or a Claude estimate if TomTom isn't set up or can't find the address. Either way they are saved to the
 *  company's route list so the same leg is always the same time. Returns how many were added. */
export async function fillMissingRoutes(ctx: Ctx, jobs: Job[]): Promise<number> {
  const routes = (await getRoutes(ctx.supabase, ctx.company.id)).map(r => r.route);
  const yard = { suburb: ctx.profile.yard_suburb.trim(), address: ctx.profile.yard_address.trim() };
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
    ? await tomtomLegs(need.map(l => ({ fromAddress: plain(l.fromAddress, l.from), toAddress: plain(l.toAddress, l.to) })), ctx.company.rules.trafficTime)
        .catch(e => { console.error("tomtom failed", e); return need.map(() => null); })
    : need.map(() => null);
  // Never save a leg that can't be a real drive (e.g. 3,700 km): try the next way instead.
  const rules = ctx.company.rules;
  tt.forEach((t, i) => { if (t && !plausibleRoute(t, rules)) { console.warn("tomtom leg rejected", todo[i], t); tt[i] = null; } });
  const rest = todo.filter((_, i) => !tt[i]);
  const ai = rest.length ? await estimateLegs(rest, routes) : [];
  let k = 0;
  const est = todo.map((_, i) => tt[i] ? { ...tt[i]!, source: "tomtom" } : (ai[k++] ? { ...ai[k - 1], source: "estimated" } : null));
  const rows = todo.flatMap((l, i) => {
    const e = est[i];
    return e && e.peakMins > 0 && plausibleRoute(e, rules)
      ? [{ company_id: ctx.company.id, from_place: l.from, to_place: l.to, two_way: l.twoWay, km: Math.max(1, Math.round(e.km)), peak_mins: Math.round(e.peakMins), source: e.source, created_by: ctx.user.id }]
      : [];
  });
  if (!rows.length) return 0;
  let { error } = await ctx.supabase.from("routes").insert(rows);
  // Before fix-10 SQL is run the database only knows "estimated": save TomTom legs under that label instead.
  if (error && /check|policy|row-level/i.test(error.message) && rows.some(r => r.source === "tomtom"))
    ({ error } = await ctx.supabase.from("routes").insert(rows.map(r => ({ ...r, source: "estimated" }))));
  if (error) throw new Error("Couldn't save the new routes: " + error.message);
  return rows.length;
}
