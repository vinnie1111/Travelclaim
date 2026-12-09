"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";
import { DEFAULT_RULES, dollars, peakForClaimed, queryExtra, type ClaimResult, type Rules } from "@/lib/engine";
import { notifyAdmins } from "@/lib/notify";

const NEEDS_SQL = "One database step is still to do: run supabase/fix-11-leg-queries.sql in Supabase > SQL Editor.";
const sqlMissing = (m: string) => /leg_queries|schema cache|does not exist/i.test(m);

/** A subbie queries one leg of their own claim. The proof picture is already uploaded to their own folder. */
export async function createQuery(input: { claimId: string; legIndex: number; extraMins: number; reason: string; proofPath: string }) {
  const { supabase, user, company, profile } = await getContext();
  const extra = Math.round(Number(input.extraMins));
  const reason = String(input.reason || "").trim().slice(0, 500);
  if (!(extra >= 1 && extra <= 300)) return { error: "Enter the extra minutes (1 to 300)." };
  if (reason.length < 3) return { error: "Say what happened, e.g. crash on the Western Ring Rd." };
  if (!input.proofPath?.startsWith(user.id + "/")) return { error: "Add a picture as proof." };
  const { data: c } = await supabase.from("claims").select("id, user_id, work_date, result, paid_at").eq("id", input.claimId).eq("user_id", user.id).single();
  if (!c) return { error: "Claim not found." };
  if (c.paid_at) return { error: "This claim is already marked paid." };
  const leg = (c.result as ClaimResult).legs[input.legIndex];
  if (!leg) return { error: "Pick the leg." };
  const { error } = await supabase.from("leg_queries").insert({
    company_id: company.id, claim_id: c.id, user_id: user.id, leg_index: input.legIndex,
    leg_label: leg.label, leg_mins: leg.mins ?? 0, extra_mins: extra, reason, proof_path: input.proofPath,
  });
  if (error) {
    await supabase.storage.from("query-proof").remove([input.proofPath]);
    return { error: sqlMissing(error.message) ? NEEDS_SQL : "Couldn't send the query: " + error.message };
  }
  // Email the company's admins (sent after this page answers).
  const more = queryExtra(leg.mins ?? 0, extra, company.rules).cents;
  await notifyAdmins(company.id, {
    kind: "query", name: profile.full_name || user.email, leg: leg.label, legMins: leg.mins ?? 0, extraMins: extra, reason,
    moreDollars: more > 0 ? dollars(more) : null,
    day: new Date(c.work_date + "T00:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
  }, { skipUserId: user.id, replyTo: user.email || undefined });
  revalidatePath(`/claims/${c.id}`);
  revalidatePath("/team");
  return { ok: true };
}

/** Take back a query that hasn't been decided yet. */
export async function withdrawQuery(id: string) {
  const { supabase, user } = await getContext();
  const { data: q } = await supabase.from("leg_queries").select("id, claim_id, proof_path").eq("id", id).eq("user_id", user.id).eq("status", "pending").single();
  if (!q) return { error: "Query not found (it may already be decided)." };
  const { error } = await supabase.from("leg_queries").delete().eq("id", q.id);
  if (error) return { error: "Couldn't withdraw: " + error.message };
  await supabase.storage.from("query-proof").remove([q.proof_path]);
  revalidatePath(`/claims/${q.claim_id}`);
  revalidatePath("/team");
  return { ok: true };
}

/** A company admin approves or declines a query. With `saveForAll`, an approved leg's new time becomes the
 *  company's usual time for that exact leg (e.g. the map only knew the suburb centre), so nobody gets the old
 *  time again. Leave it off for a one-off delay like a crash. */
export async function decideQuery(id: string, approve: boolean, note = "", saveForAll = false) {
  const { supabase, user, profile, company } = await getContext();
  if (profile.role !== "admin") return { error: "Only company admins can decide queries." };
  const { data, error } = await supabase.from("leg_queries")
    .update({ status: approve ? "approved" : "declined", admin_note: note.trim().slice(0, 300), decided_by: user.id, decided_at: new Date().toISOString() })
    .eq("id", id).eq("status", "pending").select("claim_id, leg_index, leg_mins, extra_mins");
  if (error) return { error: sqlMissing(error.message) ? NEEDS_SQL : "Couldn't save: " + error.message };
  if (!data?.length) return { error: "Already decided." };
  const q = data[0];
  const saved = approve && saveForAll ? await saveAsUsualTime(supabase, company.id, user.id, q) : {};
  revalidatePath("/team");
  revalidatePath("/settings");
  revalidatePath(`/claims/${q.claim_id}`);
  return saved.error ? { ok: true, warning: saved.error } : { ok: true };
}

type Sb = Awaited<ReturnType<typeof getContext>>["supabase"];
async function saveAsUsualTime(supabase: Sb, companyId: string, userId: string, q: { claim_id: string; leg_index: number; leg_mins: number; extra_mins: number }) {
  const { data: c } = await supabase.from("claims").select("result, rules").eq("id", q.claim_id).single();
  const leg = (c?.result as ClaimResult | undefined)?.legs[q.leg_index];
  if (!leg?.fromKey || !leg?.toKey || leg.km == null) return { error: "Approved, but this leg couldn't be saved as the usual time." };
  const rules: Rules = { ...DEFAULT_RULES, ...(c?.rules as Partial<Rules>) };
  const peak = peakForClaimed(q.leg_mins + q.extra_mins, rules.timeFactorPct);
  const row = { company_id: companyId, from_place: leg.fromKey, to_place: leg.toKey, km: leg.km, peak_mins: peak, two_way: !!leg.local, source: "saved", created_by: userId };
  const { data: old } = await supabase.from("routes").select("id").eq("company_id", companyId).ilike("from_place", leg.fromKey).ilike("to_place", leg.toKey).limit(1);
  const { error } = old?.length
    ? await supabase.from("routes").update({ km: row.km, peak_mins: peak, source: "saved" }).eq("id", old[0].id)
    : await supabase.from("routes").insert(row);
  return error ? { error: "Approved, but saving the usual time failed: " + error.message } : {};
}
