"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";
import { dollars, queryExtra, type ClaimResult } from "@/lib/engine";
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

/** A company admin approves or declines a query. The answer counts for this one claim only: approved minutes are
 *  paid on top of it. A query never changes a route's saved time for anyone else (a crash or a jam is a one-off).
 *  Saved times only change when the map finally finds an address it couldn't find before (see recheckApproximate). */
export async function decideQuery(id: string, approve: boolean, note = "") {
  const { supabase, user, profile } = await getContext();
  if (profile.role !== "admin") return { error: "Only company admins can decide queries." };
  const { data, error } = await supabase.from("leg_queries")
    .update({ status: approve ? "approved" : "declined", admin_note: note.trim().slice(0, 300), decided_by: user.id, decided_at: new Date().toISOString() })
    .eq("id", id).eq("status", "pending").select("claim_id");
  if (error) return { error: sqlMissing(error.message) ? NEEDS_SQL : "Couldn't save: " + error.message };
  if (!data?.length) return { error: "Already decided." };
  revalidatePath("/team");
  revalidatePath(`/claims/${data[0].claim_id}`);
  return { ok: true };
}
