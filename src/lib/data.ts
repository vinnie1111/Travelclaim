import "server-only";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";
import { DEFAULT_RULES, type Route, type Rules } from "./engine";

export interface Profile {
  id: string; company_id: string; role: "contractor" | "admin";
  full_name: string; form_name: string; contractor_company: string; sales_manager: string;
  yard_address: string; yard_suburb: string; signature_path: string | null;
}
export interface Company { id: string; slug: string; name: string; rules: Rules }

export const profileComplete = (p: Profile) =>
  !!(p.full_name && p.form_name && p.contractor_company && p.yard_suburb && p.signature_path);

/** Everything a signed-in page needs. Sends signed-out visitors to /login. */
export async function getContext() {
  const supabase = await supabaseServer();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", u.user.id).single<Profile>();
  if (!profile) throw new Error("No profile for this login. Check the database setup step.");
  const { data: company } = await supabase.from("companies").select("*").eq("id", profile.company_id).single<Company>();
  if (!company) throw new Error("No company found for this login.");
  company.rules = { ...DEFAULT_RULES, ...company.rules };
  return { supabase, user: u.user, profile, company };
}

export async function getRoutes(supabase: Awaited<ReturnType<typeof supabaseServer>>, companyId: string) {
  const { data } = await supabase.from("routes").select("*").eq("company_id", companyId).order("from_place");
  return (data ?? []).map(r => ({
    id: r.id as string, source: r.source as string,
    route: { from: r.from_place, to: r.to_place, km: r.km, peakMins: r.peak_mins, twoWay: r.two_way } as Route,
  }));
}

/** Same as getContext for API routes: returns null instead of redirecting. */
export async function apiContext() {
  const supabase = await supabaseServer();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", u.user.id).single<Profile>();
  const { data: company } = profile
    ? await supabase.from("companies").select("*").eq("id", profile.company_id).single<Company>()
    : { data: null };
  if (!profile || !company) return null;
  company.rules = { ...DEFAULT_RULES, ...company.rules };
  return { supabase, user: u.user, profile, company };
}

export const fail = (message: string, status = 400) => Response.json({ error: message }, { status });
