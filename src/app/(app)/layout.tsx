import Link from "next/link";
import { getContext } from "@/lib/data";
import SignOut from "@/components/SignOut";
import InstallTip from "@/components/InstallTip";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile, company } = await getContext();
  return (
    <>
      <header className="sticky top-3 z-10 px-3">
        <div className="mx-auto flex max-w-2xl items-center gap-1 rounded-full border border-white bg-white/75 p-1.5 shadow-[0_14px_34px_-18px_rgba(15,21,36,0.4)] backdrop-blur-xl">
          <Link href="/" aria-label="Claims" className="grid size-10 place-items-center rounded-full bg-white shadow-[0_4px_12px_-6px_rgba(15,21,36,0.3)]">
            <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><path d="M7 22l6-12 5 7 7-10" stroke="#2d6cdf" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
          <span className="font-display ml-1 hidden text-base font-bold tracking-tight sm:inline">Travel<span className="text-accent">Claim</span></span>
          <nav className="ml-auto flex items-center text-[15px] font-medium">
            <Link href="/" className="rounded-full px-3 py-2 hover:bg-white">Claims</Link>
            <Link href="/profile" className="rounded-full px-3 py-2 hover:bg-white">Profile</Link>
            {profile.role === "admin" && <Link href="/settings" className="rounded-full px-3 py-2 hover:bg-white">Rules</Link>}
            <SignOut />
          </nav>
        </div>
        <p className="sr-only">{company.name}</p>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">{children}</main>
      <InstallTip />
    </>
  );
}
