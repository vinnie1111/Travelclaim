import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import Brand from "@/components/Brand";
import SignOut from "@/components/SignOut";
import LegalLinks from "@/components/LegalLinks";

/** Joined with the shared link: waiting for a company admin to approve. */
export default async function Pending() {
  const supabase = await supabaseServer();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) redirect("/login");
  const { data: p } = await supabase.from("profiles").select("status, full_name").eq("id", u.user.id).maybeSingle();
  if (!p || p.status !== "pending") redirect("/");
  const first = (p.full_name || "").split(" ")[0];

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <div className="mb-8"><Brand /></div>
      <div className="card space-y-5 p-6 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-accent-soft text-accent" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
        </span>
        <div>
          <h1 className="subtitle text-[22px]">{first ? `Thanks, ${first}` : "Thanks"}. You&apos;re nearly in.</h1>
          <p className="muted mt-2">Your login is waiting for approval. You&apos;ll be let in once it&apos;s approved. Tap Check again, or come back later and sign in with your email and password.</p>
        </div>
        <p className="text-sm text-ink-soft">{u.user.email}</p>
        <a href="/pending" className="btn btn-primary min-h-12 w-full text-base">Check again</a>
        <div className="flex justify-center text-sm font-semibold"><SignOut /></div>
      </div>
      <LegalLinks className="mt-8" />
    </main>
  );
}
