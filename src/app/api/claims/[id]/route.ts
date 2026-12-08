import { revalidatePath } from "next/cache";
import { apiContext, fail } from "@/lib/data";
import { buildClaim, cleanJobs } from "@/lib/build-claim";
import { supabaseAdmin } from "@/lib/supabase/admin";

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
  const { data: old } = await ctx.supabase.from("claims").select("*").eq("id", id).eq("user_id", ctx.user.id).maybeSingle();
  if (!old) return fail("Claim not found.", 404);
  if (old.paid_at) return fail("This claim is marked as paid. Move it back to unpaid first if it really needs changing.");
  if (!("edited_at" in old)) return fail("One database step first: run supabase/fix-09-edit-claims.sql in Supabase > SQL Editor.");

  const body = (await req.json().catch(() => ({}))) as { date?: string; jobs?: unknown };
  const jobs = cleanJobs(body.jobs);
  if (!jobs?.length) return fail("No jobs received.");
  const date = String(body.date ?? "");
  const built = await buildClaim(ctx, date, jobs);
  if ("error" in built) return fail(built.error);

  // Only the server may rewrite a claim's numbers, so the change goes through the secret-key client,
  // limited to this person's own claim.
  const admin = supabaseAdmin();
  if (!admin) return fail("Editing needs the SUPABASE_SECRET_KEY setting in Vercel.");
  const { error } = await admin.from("claims").update({
    work_date: date, jobs, result: built.claim, rules: ctx.company.rules, amount_cents: built.claim.amountCents,
    pdf_path: built.pdfPath, edited_at: new Date().toISOString(),
  }).eq("id", id).eq("user_id", ctx.user.id);
  if (error) {
    await ctx.supabase.storage.from("claims").remove([built.pdfPath]);
    return fail("Couldn't save the change: " + error.message, 500);
  }
  if (old.pdf_path) await ctx.supabase.storage.from("claims").remove([old.pdf_path]);
  revalidatePath("/", "layout");
  return Response.json({ id });
}
