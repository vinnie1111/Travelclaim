import Link from "next/link";
import { getContext } from "@/lib/data";
import SignOut from "@/components/SignOut";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile, company } = await getContext();
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-4 px-4">
          <Link href="/" className="font-display text-lg font-bold tracking-tight">Travel<span className="text-accent">Claim</span></Link>
          <span className="muted hidden sm:inline">{company.name}</span>
          <nav className="ml-auto flex items-center gap-4 text-[15px] font-medium text-ink-soft">
            <Link href="/" className="hover:text-accent">Claims</Link>
            <Link href="/profile" className="hover:text-accent">Profile</Link>
            {profile.role === "admin" && <Link href="/settings" className="hover:text-accent">Rules</Link>}
            <SignOut />
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">{children}</main>
    </>
  );
}
