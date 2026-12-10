"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Office screen: a team admin marks team claims as paid (or moves them back). The contractor sees the same
 * change in their own Paid claims. Contractors can only change their own claims, so this runs with the
 * server's secret key, after checking the person is an admin and every claim is in their company.
 */
export async function setTeamPaid(ids: string[], paid: boolean) {
  const { supabase, profile, company } = await getContext();
  if (profile.role !== "admin") return { error: "Only a team admin can do this." };
  const admin = supabaseAdmin();
  if (!admin) return { error: "This needs SUPABASE_SECRET_KEY in Vercel (the same setting Team uses)." };
  const picked = ids.filter(x => typeof x === "string").slice(0, 200);
  if (!picked.length) return { error: "No claims picked." };
  // Row level security only returns claims from this admin's company.
  const { data: rows } = await supabase.from("claims").select("id").in("id", picked).eq("company_id", company.id);
  if (!rows?.length) return { error: "Claims not found." };
  const { error } = await admin.from("claims")
    .update({ paid_at: paid ? new Date().toISOString() : null })
    .in("id", rows.map(r => r.id)).eq("company_id", company.id);
  if (error) return { error: "Couldn't update: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
