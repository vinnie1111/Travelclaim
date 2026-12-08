import { apiContext, fail } from "@/lib/data";
import { buildClaim, cleanJobs } from "@/lib/build-claim";

export const maxDuration = 30;

// Save a claim: the server works out the numbers again (never trusts the browser), fills the PDF and stores both.
export async function POST(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const body = (await req.json().catch(() => ({}))) as { date?: string; jobs?: unknown };
  const jobs = cleanJobs(body.jobs);
  if (!jobs) return fail("No jobs received.");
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
