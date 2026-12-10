"use server";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { LEGAL_VERSION } from "@/lib/legal";
import { notifyAdmins } from "@/lib/notify";

export type JoinResult = { error: string } | null;

/** Shared join link: make the login, park it as "pending" in the link's company, and sign them in. */
export async function join(_: JoinResult, fd: FormData): Promise<JoinResult> {
  const admin = supabaseAdmin();
  if (!admin) return { error: "Joining isn't switched on yet. Ask the person who sent you the link." };
  const code = String(fd.get("code") || "");
  const name = String(fd.get("name") || "").trim().slice(0, 80);
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  if (!name) return { error: "Add your name so they know who you are." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That doesn't look like an email address." };
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  if (fd.get("agree") !== "yes") return { error: "Tick the box to agree to the Terms of Use and Privacy Policy." };
  const agreedAt = new Date().toISOString();

  const { data: company } = await admin.from("companies").select("*").eq("join_code", code).maybeSingle();
  if (!company || company.is_demo) return { error: "This join link has been replaced. Ask for the new one." };

  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { password_set: true, joined_by_link: true, terms_accepted_at: agreedAt, terms_version: LEGAL_VERSION },
  });
  if (error || !data.user) {
    if (/already|registered|exists/i.test(error?.message ?? "")) return { error: "That email already has a login. Sign in instead." };
    if (/password/i.test(error?.message ?? "")) return { error: "That password is too easy to guess. Try a longer one." };
    return { error: "Couldn't create your login. Try again in a minute." };
  }
  // New logins start in the first company; move this one to the link's company, waiting for approval.
  const { error: moveErr } = await admin.from("profiles")
    .update({ company_id: company.id, role: "contractor", status: "pending", full_name: name })
    .eq("id", data.user.id);
  if (moveErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: "Joining isn't fully set up yet. Ask the person who sent you the link." };
  }
  // Separate step, so joining still works before supabase/fix-06-terms.sql has been run (it's also in the login's details).
  await admin.from("profiles").update({ terms_accepted_at: agreedAt, terms_version: LEGAL_VERSION }).eq("id", data.user.id);
  // Let the company's admins know someone is waiting (sent after this page answers).
  await notifyAdmins(company.id, { kind: "join", name, email }, { replyTo: email });
  const supabase = await supabaseServer();
  await supabase.auth.signInWithPassword({ email, password });
  redirect("/pending");
}
