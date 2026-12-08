import { apiContext, fail } from "@/lib/data";
import { cleanJobs } from "@/lib/build-claim";
import { rewriteClaim } from "@/lib/rewrite-claim";

export const maxDuration = 30;

/**
 * Edit your own saved claim (date, which jobs are billed, stop order). The server works the numbers out again
 * and makes a new PDF; leg times still come only from saved routes. If it was already sent, the claim is
 * marked as changed so the next Send goes out as a correction.
 */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { date?: string; jobs?: unknown };
  const jobs = cleanJobs(body.jobs);
  if (!jobs?.length) return fail("No jobs received.");
  const out = await rewriteClaim(ctx, id, String(body.date ?? ""), jobs);
  if ("error" in out) return fail(out.error, out.status);
  return Response.json(out);
}
