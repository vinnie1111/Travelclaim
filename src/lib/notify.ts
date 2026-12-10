import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { supabaseAdmin } from "./supabase/admin";
import { emailReady, sendMail } from "./email";
import { pickSiteUrl } from "./site";
import { requestEmail, type RequestNote } from "./notify-text";

/**
 * Emails the company's admins when a subbie needs something from them (a join request or a
 * queried leg). Each admin can turn these off on the Team page; that choice is kept in their
 * login's details (user_metadata.notify_requests = false), so no database step is needed.
 *
 * Runs after the subbie's page has answered, so a slow or failed email never holds them up.
 * Needs SUPABASE_SECRET_KEY (to find the admins) plus RESEND_API_KEY + EMAIL_FROM.
 */
export async function notifyAdmins(companyId: string, note: RequestNote, opts: { skipUserId?: string; replyTo?: string } = {}) {
  const admin = supabaseAdmin();
  if (!admin || !emailReady()) return;
  // Never email anyone about a "Try the demo" company.
  const { data: co } = await admin.from("companies").select("*").eq("id", companyId).maybeSingle();
  if (!co || co.is_demo) return;
  const teamUrl = `${await siteOrigin()}/team`;
  after(async () => {
    try {
      const { data: rows } = await admin.from("profiles").select("*").eq("company_id", companyId).eq("role", "admin");
      const admins = (rows ?? []).filter(r => (r.status ?? "active") === "active" && r.id !== opts.skipUserId);
      const mail = requestEmail(note, teamUrl);
      // One admin's problem (no email, bad address) never stops the others getting theirs.
      await Promise.allSettled(admins.map(async r => {
        const { data } = await admin.auth.admin.getUserById(r.id);
        const u = data?.user;
        if (!u?.email || u.user_metadata?.notify_requests === false) return;
        const err = await sendMail({ to: u.email, replyTo: opts.replyTo, ...mail });
        if (err) console.error("notifyAdmins:", err);
      }));
    } catch (e) {
      console.error("notifyAdmins failed", e);
    }
  });
}

async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return pickSiteUrl(`${proto}://${host}`);
}
