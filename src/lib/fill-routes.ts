import "server-only";
import { getRoutes, type apiContext } from "./data";
import { computeClaim, type Job } from "./engine";
import { estimateLegs } from "./runsheet";

type Ctx = NonNullable<Awaited<ReturnType<typeof apiContext>>>;

/** Legs with no saved route: Claude estimates peak km/minutes once, and they are saved to the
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
  const est = await estimateLegs(todo, routes);
  const rows = todo.flatMap((l, i) => {
    const e = est[i];
    return e && e.peakMins > 0
      ? [{ company_id: ctx.company.id, from_place: l.from, to_place: l.to, two_way: l.twoWay, km: Math.max(1, Math.round(e.km)), peak_mins: Math.round(e.peakMins), source: "estimated", created_by: ctx.user.id }]
      : [];
  });
  if (!rows.length) return 0;
  const { error } = await ctx.supabase.from("routes").insert(rows);
  if (error) throw new Error("Couldn't save the new routes: " + error.message);
  return rows.length;
}
