"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";

// Delete your own claims (one, or a whole page with "Delete all"), plus their PDFs and run sheet screenshots.
export async function deleteClaims(ids: string[]) {
  const { supabase, user } = await getContext();
  if (!ids.length) return { error: "No claims picked." };
  const { data: rows } = await supabase.from("claims").select("id, pdf_path, screenshot_path").in("id", ids.slice(0, 31)).eq("user_id", user.id);
  if (!rows?.length) return { error: "Claim not found." };
  // Proof pictures for leg queries on these claims go too (none before fix-11 SQL).
  const { data: proofs } = await supabase.from("leg_queries").select("proof_path").in("claim_id", rows.map(r => r.id)).eq("user_id", user.id);
  const { error } = await supabase.from("claims").delete().in("id", rows.map(r => r.id)).eq("user_id", user.id);
  if (error) return { error: "Couldn't delete: " + error.message };
  const pdfs = rows.map(r => r.pdf_path).filter(Boolean), shots = rows.map(r => r.screenshot_path).filter(Boolean);
  if (pdfs.length) await supabase.storage.from("claims").remove(pdfs);
  if (shots.length) await supabase.storage.from("run-sheets").remove(shots);
  if (proofs?.length) await supabase.storage.from("query-proof").remove(proofs.map(q => q.proof_path));
  revalidatePath("/", "layout"); // every claims screen, so the page updates without a second trip
  return { ok: true };
}

export async function deleteClaim(id: string) {
  return deleteClaims([id]);
}

// Mark claims as paid (moves them to Paid claims), or move them back to "To be paid".
export async function setPaid(ids: string[], paid: boolean) {
  const { supabase, user } = await getContext();
  if (!ids.length) return { error: "No claims picked." };
  const { error } = await supabase.from("claims")
    .update({ paid_at: paid ? new Date().toISOString() : null })
    .in("id", ids.slice(0, 31)).eq("user_id", user.id);
  if (error) {
    if (/paid_at/.test(error.message)) return { error: "One database step is still to do: run supabase/fix-03-paid-claims.sql in Supabase SQL Editor." };
    return { error: "Couldn't update: " + error.message };
  }
  revalidatePath("/", "layout"); // every claims screen, so the page updates without a second trip
  return { ok: true };
}
