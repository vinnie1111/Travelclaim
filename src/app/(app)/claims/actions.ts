"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";

// Delete one of your own claims, plus its PDF and run sheet screenshot.
export async function deleteClaim(id: string) {
  const { supabase, user } = await getContext();
  const { data: c } = await supabase.from("claims").select("pdf_path, screenshot_path").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!c) return { error: "Claim not found." };
  const { error } = await supabase.from("claims").delete().eq("id", id).eq("user_id", user.id);
  if (error) return { error: "Couldn't delete the claim: " + error.message };
  if (c.pdf_path) await supabase.storage.from("claims").remove([c.pdf_path]);
  if (c.screenshot_path) await supabase.storage.from("run-sheets").remove([c.screenshot_path]);
  revalidatePath("/");
  return { ok: true };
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
  revalidatePath("/");
  return { ok: true };
}
