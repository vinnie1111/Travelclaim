import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";
import { DEFAULT_RULES, type Route, type Rules } from "./engine";

export interface Profile {
  id: string; company_id: string; role: "contractor" | "admin";
  full_name: string; form_name: string; contractor_company: string; sales_manager: string;
  yard_address: string; yard_suburb: string; signature_path: string | null;
  status?: "active" | "pending"; // pending = joined with the shared link, waiting for an admin
  terms_accepted_at?: string | null; // after supabase/fix-06-terms.sql
  send_to?: string | null; // after supabase/fix-08-send-to.sql: this person's own "send claims to" email
}
export interface Company { id: string; slug: string; name: string; rules: Rules; join_code?: string | null; claims_email?: string | null;
  is_demo?: boolean; // a "Try the demo" sandbox (supabase/fix-15-demo.sql): made-up data, no emails, no map or AI lookups
}

/** Where this person's claims are emailed: their own address if they set one, else the company's. */
export const sendToFor = (p: Profile, c: Company) => (p.send_to?.trim() || c.claims_email?.trim() || "").toLowerCase();

export const profileComplete = (p: Profile) =>
  !!(p.full_name && p.form_name && p.contractor_company && p.yard_suburb && p.signature_path);

/** The user id inside the login cookie. Not trusted on its own: the database checks the token on every query. */
async function cookieUserId(supabase: Awaited<ReturnType<typeof supabaseServer>>) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  try { return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub as string; } catch { return null; }
}

type ProfileRow = Profile & { company: Company | null };

/**
 * Everything a signed-in page needs. Sends signed-out visitors to /login.
 * Speed: the login check and the profile + company lookup run at the same time (one trip to
 * Supabase instead of four), and cache() shares the answer between the layout and the page.
 */
export const getContext = cache(async () => {
  const supabase = await supabaseServer();
  const id = await cookieUserId(supabase);
  if (!id) redirect("/login");
  const profileQuery = () => supabase.from("profiles").select("*, company:companies(*)").eq("id", id).maybeSingle<ProfileRow>();
  const [{ data: c }, first] = await Promise.all([supabase.auth.getClaims(), profileQuery()]);
  const claims = c?.claims;
  if (!claims || claims.sub !== id) redirect("/login");
  const user = { id, email: (claims.email as string | undefined) ?? "", user_metadata: (claims.user_metadata ?? {}) as Record<string, unknown> };
  // Signed in with an invite (or new-password) link but never chose a password: finish that first.
  const viaInvite = (claims.amr as { method: string }[] | undefined)?.some(a => a.method === "invite" || a.method === "recovery");
  if (viaInvite && !user.user_metadata.password_set) redirect("/set-password?new=1");
  let row = first.data;
  if (first.error) redirect("/problem?code=no-tables");
  if (!row) {
    // Login was added before the database setup ran: create the missing profile.
    await supabase.rpc("ensure_profile");
    ({ data: row } = await profileQuery());
    if (!row) redirect("/problem?code=no-profile");
  }
  if (row.status === "pending") redirect("/pending");
  // Logins made before the Terms existed agree once, at their next visit.
  if (!row.terms_accepted_at && !user.user_metadata.terms_accepted_at) redirect("/accept-terms");
  const { company, ...profile } = row;
  if (!company) redirect("/problem?code=no-company");
  company.rules = { ...DEFAULT_RULES, ...company.rules };
  return { supabase, user, profile: profile as Profile, company };
});

export async function getRoutes(supabase: Awaited<ReturnType<typeof supabaseServer>>, companyId: string) {
  const { data } = await supabase.from("routes").select("*").eq("company_id", companyId).order("from_place");
  return (data ?? []).map(r => ({
    id: r.id as string, source: r.source as string, accuracy: (r.accuracy as string | undefined) ?? "exact",
    route: { from: r.from_place, to: r.to_place, km: r.km, peakMins: r.peak_mins, twoWay: r.two_way, source: r.source, accuracy: r.accuracy ?? undefined } as Route,
  }));
}

/** Same as getContext for API routes: returns null instead of redirecting. */
export async function apiContext() {
  const supabase = await supabaseServer();
  const id = await cookieUserId(supabase);
  if (!id) return null;
  const [{ data: c }, { data: row }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.from("profiles").select("*, company:companies(*)").eq("id", id).maybeSingle<ProfileRow>(),
  ]);
  if (!c?.claims || c.claims.sub !== id || !row?.company) return null;
  const { company, ...profile } = row;
  company.rules = { ...DEFAULT_RULES, ...company.rules };
  return { supabase, user: { id, email: (c.claims.email as string | undefined) ?? "" }, profile: profile as Profile, company };
}

export const fail = (message: string, status = 400) => Response.json({ error: message }, { status });
