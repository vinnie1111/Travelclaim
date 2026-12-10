"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pickSiteUrl } from "@/lib/site";

export type LinkResult = { ok: true; email: string; link: string; fresh: boolean } | { ok: false; error: string } | null;

const NO_KEY = "Invites aren't switched on yet: SUPABASE_SECRET_KEY is missing in Vercel.";

/** Signed-in company admin plus the secret-key client. */
async function adminCtx() {
  const ctx = await getContext();
  if (ctx.profile.role !== "admin") throw new Error("Only company admins can invite people.");
  // The demo never makes real logins or links: its people are made up.
  return { ...ctx, admin: ctx.company.is_demo ? null : supabaseAdmin() };
}

/** The address to put in links: https://travelclaimapp.com on the live site (see lib/site.ts). */
async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return pickSiteUrl(`${proto}://${host}`);
}

const confirmLink = async (tokenHash: string, type: "invite" | "recovery") =>
  `${await origin()}/auth/confirm?token_hash=${encodeURIComponent(tokenHash)}&type=${type}`;

/** Make a one-time link for a new subbie. They open it, choose a password, and land in this company. */
export async function invite(_: LinkResult, fd: FormData): Promise<LinkResult> {
  const { admin, company } = await adminCtx();
  if (!admin) return { ok: false, error: NO_KEY };
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const name = String(fd.get("name") || "").trim().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That doesn't look like an email address." };

  const { data, error } = await admin.auth.admin.generateLink({ type: "invite", email });
  if (error || !data.user) {
    if (/already|registered|exists/i.test(error?.message ?? "")) {
      return { ok: false, error: "That email already has a login. If they're on your team, tap New link beside their name." };
    }
    return { ok: false, error: "Couldn't make the invite. Try again in a minute." };
  }
  // Invited before but never used it: Supabase hands back the same login with a fresh link.
  const isNew = Date.now() - new Date(data.user.created_at).getTime() < 5 * 60_000 && !data.user.last_sign_in_at;
  if (!isNew) {
    const { data: p } = await admin.from("profiles").select("company_id").eq("id", data.user.id).maybeSingle();
    if (p?.company_id !== company.id) return { ok: false, error: "That email already has a login with another company." };
    revalidatePath("/team");
    return { ok: true, email, link: await confirmLink(data.properties.hashed_token, "invite"), fresh: true };
  }
  // New logins start in the first company; file this one under the inviting admin's company.
  const { error: moveErr } = await admin.from("profiles")
    .update({ company_id: company.id, role: "contractor", ...(name ? { full_name: name } : {}) })
    .eq("id", data.user.id);
  if (moveErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { ok: false, error: "The database needs a one-off update first: run supabase/fix-04-team-invites.sql in Supabase." };
  }
  revalidatePath("/team");
  return { ok: true, email, link: await confirmLink(data.properties.hashed_token, "invite"), fresh: true };
}

/** Someone on the team in this company, or null. */
async function member(admin: NonNullable<ReturnType<typeof supabaseAdmin>>, companyId: string, id: string) {
  const { data: p } = await admin.from("profiles").select("id, company_id").eq("id", id).maybeSingle();
  if (!p || p.company_id !== companyId) return null;
  const { data } = await admin.auth.admin.getUserById(id);
  return data.user ?? null;
}

/** New one-time link for someone already on the team: an unused invite, or a forgotten password. */
export async function newLink(id: string): Promise<LinkResult> {
  const { admin, company } = await adminCtx();
  if (!admin) return { ok: false, error: NO_KEY };
  const user = await member(admin, company.id, id);
  if (!user?.email) return { ok: false, error: "Couldn't find that person." };
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: user.email });
  if (error) return { ok: false, error: "Couldn't make a new link. Try again in a minute." };
  return { ok: true, email: user.email, link: await confirmLink(data.properties.hashed_token, "recovery"), fresh: false };
}

/** Cancel an invite that hasn't been used. People who have joined can't be removed here. */
export async function cancelInvite(fd: FormData) {
  const { admin, company, user: me } = await adminCtx();
  const id = String(fd.get("id") || "");
  if (!admin || id === me.id) return;
  const user = await member(admin, company.id, id);
  if (!user || user.user_metadata?.password_set || !user.invited_at) return;
  await admin.auth.admin.deleteUser(id);
  revalidatePath("/team");
}

/** The company's shared join link, e.g. https://travelclaimapp.com/join/ab12cd34ef56. */
export async function joinLinkFor(code: string) {
  return `${await origin()}/join/${code}`;
}

/** Replace the shared join link. The old one stops working straight away. */
export async function newJoinLink() {
  const { supabase, company } = await adminCtx();
  if (company.is_demo) return;
  const code = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  await supabase.from("companies").update({ join_code: code }).eq("id", company.id);
  revalidatePath("/team");
}

/** Someone waiting for approval in this company, or null. */
async function pendingMember(admin: NonNullable<ReturnType<typeof supabaseAdmin>>, companyId: string, id: string) {
  const { data: p } = await admin.from("profiles").select("id").eq("id", id).eq("company_id", companyId).eq("status", "pending").maybeSingle();
  return p;
}

/** Let someone who joined with the link start making claims. */
export async function approve(fd: FormData) {
  const { admin, company } = await adminCtx();
  const id = String(fd.get("id") || "");
  if (!admin || !(await pendingMember(admin, company.id, id))) return;
  await admin.from("profiles").update({ status: "active" }).eq("id", id).eq("company_id", company.id);
  revalidatePath("/team");
  revalidatePath("/", "layout");
}

/** Turn away someone who joined with the link: their login is deleted. */
export async function reject(fd: FormData) {
  const { admin, company } = await adminCtx();
  const id = String(fd.get("id") || "");
  if (!admin || !(await pendingMember(admin, company.id, id))) return;
  await admin.auth.admin.deleteUser(id);
  revalidatePath("/team");
  revalidatePath("/", "layout");
}

export type SaveResult = { ok: boolean; text: string } | null;

/** The company's usual "send claims to" email. Everyone's Send button uses it unless they set their own on Profile. */
export async function setClaimsEmail(_: SaveResult, fd: FormData): Promise<SaveResult> {
  const { supabase, company, profile } = await getContext();
  if (profile.role !== "admin") return { ok: false, text: "Only company admins can change this." };
  const email = String(fd.get("claims_email") || "").trim().toLowerCase();
  if (email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) return { ok: false, text: "That doesn't look like an email address." };
  const { error } = await supabase.from("companies").update({ claims_email: email || null }).eq("id", company.id);
  if (error) return { ok: false, text: /claims_email/.test(error.message) ? "One database step first: run supabase/fix-08-send-to.sql in Supabase > SQL Editor." : "Couldn't save: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true, text: email ? "Saved. Claims now go to " + email + "." : "Cleared." };
}

/** This admin's own switch for "email me when a subbie needs me" (join requests, leg queries). */
export async function setNotify(on: boolean): Promise<SaveResult> {
  const { supabase, profile } = await getContext();
  if (profile.role !== "admin") return { ok: false, text: "Only company admins get these emails." };
  const { error } = await supabase.auth.updateUser({ data: { notify_requests: on } });
  if (error) return { ok: false, text: "Couldn't save: " + error.message };
  revalidatePath("/team");
  return { ok: true, text: on ? "On. We'll email you." : "Off. No emails." };
}
