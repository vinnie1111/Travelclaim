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
  if (!claim.missing.length) return 0;
  const addr = (place: string) =>
    place === yard.suburb ? `the yard at ${yard.address}` : (claim.stops.find(s => s.suburb === place)?.address ?? place) + ", VIC";
  const todo = claim.missing.map(l => ({ from: l.from, to: l.to, fromAddress: addr(l.from), toAddress: addr(l.to) }));
  const est = await estimateLegs(todo, routes);
  const rows = todo.flatMap((l, i) => {
    const e = est[i];
    return e && e.km > 0 && e.peakMins > 0
      ? [{ company_id: ctx.company.id, from_place: l.from, to_place: l.to, km: Math.round(e.km), peak_mins: Math.round(e.peakMins), source: "estimated", created_by: ctx.user.id }]
      : [];
  });
  const { error } = await ctx.supabase.from("routes").insert(rows);
  if (error) throw new Error("Couldn't save the new routes: " + error.message);
  return rows.length;
}
