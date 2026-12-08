import { apiContext, fail } from "@/lib/data";
import { buildClaim, cleanJobs } from "@/lib/build-claim";
import { rewriteClaim } from "@/lib/rewrite-claim";

export const maxDuration = 30;

// Save a claim: the server works out the numbers again (never trusts the browser), fills the PDF and stores both.
// With replaceId, the new run sheet replaces that saved claim (same as an edit) instead of adding a second one.
export async function POST(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const body = (await req.json().catch(() => ({}))) as { date?: string; jobs?: unknown; replaceId?: unknown };
  const jobs = cleanJobs(body.jobs);
  if (!jobs) return fail("No jobs received.");
  if (typeof body.replaceId === "string" && body.replaceId) {
    const out = await rewriteClaim(ctx, body.replaceId, String(body.date ?? ""), jobs);
    if ("error" in out) return fail(out.error, out.status);
    return Response.json({ id: out.id, replaced: true });
  }
  const built = await buildClaim(ctx, String(body.date ?? ""), jobs);
  if ("error" in built) return fail(built.error);
  const { company, supabase, user } = ctx;
  const { data, error } = await supabase.from("claims").insert({
    company_id: company.id, user_id: user.id, work_date: body.date,
    jobs, result: built.claim, rules: company.rules, amount_cents: built.claim.amountCents,
    screenshot_path: null, pdf_path: built.pdfPath, // run sheet screenshots are never kept
  }).select("id").single();
  if (error) return fail("Couldn't save the claim: " + error.message, 500);
  return Response.json({ id: data.id });
}
