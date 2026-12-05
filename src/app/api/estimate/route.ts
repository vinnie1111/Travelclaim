import { apiContext, fail, getRoutes } from "@/lib/data";
import { computeClaim, type Job } from "@/lib/engine";
import { estimateLegs } from "@/lib/runsheet";

export const maxDuration = 60;

// Legs with no saved route: Claude estimates peak km/minutes, and they are saved to the company's route list.
export async function POST(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const { jobs } = (await req.json()) as { jobs: Job[] };
  const routes = (await getRoutes(ctx.supabase, ctx.company.id)).map(r => r.route);
  const yard = { suburb: ctx.profile.yard_suburb, address: ctx.profile.yard_address };
  const claim = computeClaim(jobs, yard, routes, ctx.company.rules);
  if (!claim.missing.length) return Response.json({ added: 0 });
  const addr = (place: string) =>
    place === yard.suburb ? `the yard at ${yard.address}` : (claim.stops.find(s => s.suburb === place)?.address ?? place) + ", VIC";
  const todo = claim.missing.map(l => ({ from: l.from, to: l.to, fromAddress: addr(l.from), toAddress: addr(l.to) }));
  let est;
  try { est = await estimateLegs(todo, routes); }
  catch (e) { console.error("estimate failed", e); return fail("Couldn't estimate those legs. Try again.", 502); }
  const rows = todo.flatMap((l, i) => {
    const e = est[i];
    return e && e.km > 0 && e.peakMins > 0
      ? [{ company_id: ctx.company.id, from_place: l.from, to_place: l.to, km: Math.round(e.km), peak_mins: Math.round(e.peakMins), source: "estimated", created_by: ctx.user.id }]
      : [];
  });
  const { error } = await ctx.supabase.from("routes").insert(rows);
  if (error) return fail("Couldn't save the new routes: " + error.message, 500);
  return Response.json({ added: rows.length });
}
