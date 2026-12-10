import { apiContext, fail } from "@/lib/data";
import type { Job } from "@/lib/engine";
import { fillMissingRoutes } from "@/lib/fill-routes";

export const maxDuration = 60;

// Fallback for the "Work out new legs" button, if working them out automatically failed.
export async function POST(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  if (ctx.company.is_demo) return fail("Working out new drive times is switched off in the demo.", 403);
  const { jobs, date } = (await req.json()) as { jobs: Job[]; date?: string };
  try { return Response.json({ added: await fillMissingRoutes(ctx, jobs, date) }); }
  catch (e) { console.error("estimate failed", e); return fail("Couldn't work out those legs. Try again.", 502); }
}
