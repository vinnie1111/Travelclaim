import "server-only";
import { computeClaim, type ClaimResult, type Job } from "./engine";
import { buildClaimPdf, claimFileName } from "./pdf";
import { getRoutes, profileComplete, type apiContext } from "./data";

type Ctx = NonNullable<Awaited<ReturnType<typeof apiContext>>>;

/** Keep only the job details the claim needs: nothing else from the run sheet is ever stored. */
export function cleanJobs(jobs: unknown): Job[] | null {
  if (!Array.isArray(jobs)) return null;
  const str = (v: unknown) => String(v ?? "").slice(0, 200);
  return (jobs as Job[]).slice(0, 60).map(j => ({
    jobNo: str(j.jobNo), builder: str(j.builder), address: str(j.address), suburb: str(j.suburb), product: str(j.product),
    direction: j.direction === "dismantle" ? "dismantle" : "install", rectification: !!j.rectification,
    ...(Number.isInteger(j.row) ? { row: j.row } : {}),
  }));
}

/**
 * Works the numbers out on the server (never trusts the browser), fills the PDF and stores it.
 * Used for new claims and for edits. Returns an error message in plain words, or the claim and PDF path.
 */
export async function buildClaim(ctx: Ctx, date: string, jobs: Job[]): Promise<{ error: string } | { claim: ClaimResult; pdfPath: string }> {
  const { profile, company, supabase, user } = ctx;
  if (!profileComplete(profile)) return { error: "Finish your profile (including your signature) first." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Missing work date." };
  const routes = (await getRoutes(supabase, company.id)).map(r => r.route);
  const claim = computeClaim(jobs, { suburb: profile.yard_suburb, address: profile.yard_address }, routes, company.rules);
  if (!claim.legs.length) return { error: "Every job is a rectification (or left off), so there is no travel claim for this day." };
  if (claim.missing.length) return { error: "Some legs have no route time yet." };
  if (claim.legs.some(l => l.check)) return { error: "A leg is still borrowing another street's time. Tap Work out first." };

  const sig = await supabase.storage.from("signatures").download(profile.signature_path!);
  const pdf = await buildClaimPdf({
    date, claim, rules: company.rules, companyName: company.name,
    profile: {
      formName: profile.form_name, company: profile.contractor_company, salesManager: profile.sales_manager,
      fullName: profile.full_name, yardAddress: profile.yard_address,
    },
    signaturePng: sig.data ? new Uint8Array(await sig.data.arrayBuffer()) : null,
  });
  const pdfPath = `${user.id}/${Date.now()}-${claimFileName(date)}`;
  const up = await supabase.storage.from("claims").upload(pdfPath, pdf, { contentType: "application/pdf" });
  if (up.error) return { error: "Couldn't store the PDF: " + up.error.message };
  return { claim, pdfPath };
}
