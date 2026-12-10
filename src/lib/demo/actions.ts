"use server";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "../supabase/admin";
import { supabaseServer } from "../supabase/server";
import { getContext } from "../data";
import { createSandbox, deleteSandbox } from "./sandbox";

/** Where the office lands: Team, with the queried leg waiting. (Becomes the office claims screen once that's in.) */
const OFFICE_HOME = "/team";

export type DemoResult = { error: string } | null;

/** Sign this browser in as `email` with a one-time server link (nothing is emailed; demo logins have no password). */
async function signInAs(admin: NonNullable<ReturnType<typeof supabaseAdmin>>, email: string) {
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) return false;
  const supabase = await supabaseServer();
  await supabase.auth.signOut({ scope: "local" });
  const { error: vErr } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: data.properties.hashed_token });
  return !vErr;
}

/** "Open the demo": a fresh made-up company just for this visitor, signed in as its office admin. */
export async function startDemo(): Promise<DemoResult> {
  const admin = supabaseAdmin();
  if (!admin) return { error: "The demo isn't switched on yet." };
  const made = await createSandbox(admin);
  if (!made.ok) return { error: made.error };
  if (!(await signInAs(admin, made.officeEmail))) {
    await deleteSandbox(admin, made.companyId).catch(() => {});
    return { error: "Couldn't open the demo. Please try again in a minute." };
  }
  redirect(OFFICE_HOME);
}

/** The demo bar's "Viewing as": switch between the office and the made-up contractors of the SAME demo company. */
export async function switchDemoUser(fd: FormData) {
  const { company, user } = await getContext();
  const target = String(fd.get("id") || "");
  const admin = supabaseAdmin();
  if (!company.is_demo || !admin || !target || target === user.id) redirect("/");
  const { data: p } = await admin.from("profiles").select("id, role, company_id").eq("id", target).maybeSingle();
  if (!p || p.company_id !== company.id) redirect("/");
  const { data } = await admin.auth.admin.getUserById(target);
  if (!data.user?.email || !(await signInAs(admin, data.user.email))) redirect("/");
  redirect(p.role === "admin" ? OFFICE_HOME : "/");
}

/** "Leave demo": deletes this visitor's demo company straight away and signs out. */
export async function leaveDemo() {
  const { company } = await getContext();
  const admin = supabaseAdmin();
  const supabase = await supabaseServer();
  await supabase.auth.signOut({ scope: "local" });
  if (company.is_demo && admin) await deleteSandbox(admin, company.id).catch(e => console.error("leave demo failed", e));
  redirect("/try?left=1");
}
