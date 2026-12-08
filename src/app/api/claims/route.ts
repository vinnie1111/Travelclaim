import { apiContext, fail, getRoutes, profileComplete } from "@/lib/data";
import { computeClaim, type Job } from "@/lib/engine";
import { buildClaimPdf, claimFileName } from "@/lib/pdf";

export const maxDuration = 30;

// Save a claim: the server works out the numbers again (never trusts the browser), fills the PDF and stores both.
export async function POST(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const { profile, company, supabase, user } = ctx;
  if (!profileComplete(profile)) return fail("Finish your profile (including your signature) first.");
  const body = (await req.json()) as { date: string; jobs: Job[] };
  if (!Array.isArray(body.jobs)) return fail("No jobs received.");
  // Keep only the job details the claim needs: nothing else from the run sheet is ever stored.
  const str = (v: unknown) => String(v ?? "").slice(0, 200);
  body.jobs = body.jobs.slice(0, 60).map(j => ({
    jobNo: str(j.jobNo), builder: str(j.builder), address: str(j.address), suburb: str(j.suburb), product: str(j.product),
    direction: j.direction === "dismantle" ? "dismantle" : "install", rectification: !!j.rectification,
    ...(Number.isInteger(j.row) ? { row: j.row } : {}),
  }));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date)) return fail("Missing work date.");
  const routes = (await getRoutes(supabase, company.id)).map(r => r.route);
  const claim = computeClaim(body.jobs, { suburb: profile.yard_suburb, address: profile.yard_address }, routes, company.rules);
  if (!claim.legs.length) return fail("Every job is a rectification, so there is no travel claim for this day.");
  if (claim.missing.length) return fail("Some legs have no route time yet.");
  if (claim.legs.some(l => l.check)) return fail("A leg is still borrowing another street's time. Tap Work out first.");

  const sig = await supabase.storage.from("signatures").download(profile.signature_path!);
  const pdf = await buildClaimPdf({
    date: body.date, claim, rules: company.rules,
    profile: { formName: profile.form_name, company: profile.contractor_company, salesManager: profile.sales_manager },
    signaturePng: sig.data ? new Uint8Array(await sig.data.arrayBuffer()) : null,
  });
  const pdfPath = `${user.id}/${Date.now()}-${claimFileName(body.date)}`;
  const up = await supabase.storage.from("claims").upload(pdfPath, pdf, { contentType: "application/pdf" });
  if (up.error) return fail("Couldn't store the PDF: " + up.error.message, 500);

  const { data, error } = await supabase.from("claims").insert({
    company_id: company.id, user_id: user.id, work_date: body.date,
    jobs: body.jobs, result: claim, rules: company.rules, amount_cents: claim.amountCents,
    screenshot_path: null, pdf_path: pdfPath, // run sheet screenshots are never kept
  }).select("id").single();
  if (error) return fail("Couldn't save the claim: " + error.message, 500);
  return Response.json({ id: data.id });
}
