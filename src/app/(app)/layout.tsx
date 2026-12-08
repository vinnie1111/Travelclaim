import Link from "next/link";
import { getContext } from "@/lib/data";
import NavLinks from "@/components/NavLinks";
import InstallTip from "@/components/InstallTip";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile, company } = await getContext();
  return (
    <>
      <header className="sticky top-3 z-10 px-3">
        <div className="mx-auto flex max-w-2xl items-center gap-1 rounded-full border border-white/90 bg-white/70 p-1.5 shadow-[0_1px_0_#fff_inset,0_12px_32px_-18px_rgba(15,21,36,0.35)] backdrop-blur-xl">
          <Link href="/" aria-label="Claims" className="grid size-9 shrink-0 place-items-center rounded-full bg-white shadow-[0_4px_12px_-6px_rgba(15,21,36,0.3)]">
            <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true"><path d="M7 22l6-12 5 7 7-10" stroke="#2d6cdf" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
          <span className="font-display ml-1.5 hidden text-[15px] font-bold tracking-[-0.02em] sm:inline">Travel<span className="text-accent">Claim</span></span>
          <NavLinks admin={profile.role === "admin"} />
        </div>
        <p className="sr-only">{company.name}</p>
      </header>
      <main className="mx-auto max-w-2xl px-4 pt-7 pb-16">{children}</main>
      <InstallTip />
    </>
  );
}
