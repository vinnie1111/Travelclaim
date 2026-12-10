import Link from "next/link";
import { getContext } from "@/lib/data";
import NavLinks from "@/components/NavLinks";
import InstallTip from "@/components/InstallTip";
import LegalLinks from "@/components/LegalLinks";
import BottomBar from "@/components/BottomBar";
import { supabaseAdmin } from "@/lib/supabase/admin";
import DemoBar, { type DemoPersonOption } from "@/components/DemoBar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile, company, user } = await getContext();
  // Admins see a dot on Team when someone joined with the join link and is waiting.
  let waiting = 0;
  const admin = profile.role === "admin" ? supabaseAdmin() : null;
  if (admin) {
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("company_id", company.id).eq("status", "pending");
    waiting = count ?? 0;
  }
  // "Try the demo" sandbox: who the visitor can switch to (the office and the made-up contractors).
  let demoPeople: DemoPersonOption[] = [];
  const demoAdmin = company.is_demo ? admin ?? supabaseAdmin() : null;
  if (demoAdmin) {
    const { data } = await demoAdmin.from("profiles").select("id, role, full_name, contractor_company").eq("company_id", company.id).order("role").order("full_name");
    demoPeople = (data ?? []).map(p => ({ id: p.id, label: p.role === "admin" ? `${p.full_name} (office)` : `${p.full_name} (contractor)` }));
  }
  return (
    <>
      <header className="sticky top-3 z-10 px-3">
        {company.is_demo && <DemoBar people={demoPeople} me={user.id} />}
        <div className="mx-auto flex max-w-2xl items-center gap-1 card rounded-full p-1.5 max-sm:mx-0 max-sm:w-fit max-sm:pr-4">
          <Link href="/" aria-label="Claims" className="grid size-9 shrink-0 place-items-center rounded-full bg-white shadow-[0_4px_12px_-6px_rgba(15,21,36,0.3)]">
            <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true"><path d="M7 22l6-12 5 7 7-10" stroke="#2d6cdf" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
          <span className="font-display ml-1.5 text-[15px] font-bold tracking-[-0.02em]">Travel<span className="text-accent">Claim</span></span>
          <div className="ml-auto hidden sm:flex"><NavLinks admin={profile.role === "admin"} waiting={waiting} /></div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pt-6 pb-10">{children}</main>
      <footer className="pb-32 sm:pb-10"><LegalLinks /></footer>
      <BottomBar admin={profile.role === "admin"} waiting={waiting} />
      {!company.is_demo && <InstallTip />}
    </>
  );
}
