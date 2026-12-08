import "server-only";
import { revalidatePath } from "next/cache";
import type { Job } from "./engine";
import { buildClaim } from "./build-claim";
import type { apiContext } from "./data";
import { supabaseAdmin } from "./supabase/admin";

type Ctx = NonNullable<Awaited<ReturnType<typeof apiContext>>>;

/**
 * Rewrites one of your own saved claims in place: used by "Edit claim" and by "Replace the old claim" on a new upload.
 * The server works the numbers out again and makes a new PDF. The claim keeps its id, so its Sent date and any
 * leg queries stay with it; edited_at is set, so a claim that was already sent offers "Send correction".
 * Paid claims can't be rewritten.
 */
export async function rewriteClaim(ctx: Ctx, id: string, date: string, jobs: Job[]): Promise<{ error: string; status?: number } | { id: string }> {
  const { data: old } = await ctx.supabase.from("claims").select("*").eq("id", id).eq("user_id", ctx.user.id).maybeSingle();
  if (!old) return { error: "Claim not found.", status: 404 };
  if (old.paid_at) return { error: "This claim is marked as paid. Move it back to unpaid first if it really needs changing." };
  if (!("edited_at" in old)) return { error: "One database step first: run supabase/fix-09-edit-claims.sql in Supabase > SQL Editor." };

  const built = await buildClaim(ctx, date, jobs);
  if ("error" in built) return built;

  // Only the server may rewrite a claim's numbers, so the change goes through the secret-key client,
  // limited to this person's own claim.
  const admin = supabaseAdmin();
  if (!admin) return { error: "Changing a saved claim needs the SUPABASE_SECRET_KEY setting in Vercel." };
  const { error } = await admin.from("claims").update({
    work_date: date, jobs, result: built.claim, rules: ctx.company.rules, amount_cents: built.claim.amountCents,
    pdf_path: built.pdfPath, edited_at: new Date().toISOString(),
  }).eq("id", id).eq("user_id", ctx.user.id);
  if (error) {
    await ctx.supabase.storage.from("claims").remove([built.pdfPath]);
    return { error: "Couldn't save the change: " + error.message, status: 500 };
  }
  if (old.pdf_path) await ctx.supabase.storage.from("claims").remove([old.pdf_path]);
  revalidatePath("/", "layout");
  return { id };
}
