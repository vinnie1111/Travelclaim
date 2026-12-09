"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const I = {
  claims: <path d="M7 4h10a2 2 0 0 1 2 2v14l-3-2-2 2-2-2-2 2-2-2-3 2V6a2 2 0 0 1 2-2zM9 9h6M9 13h4" />,
  profile: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />,
  rules: <path d="M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4" />,
  team: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />,
};
const Icon = ({ d }: { d: React.ReactNode }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

/** Phone menu: tabs at the bottom, in thumb reach, with a big New claim button in the middle. Computers keep the top menu. */
export default function BottomBar({ admin, waiting = 0 }: { admin: boolean; waiting?: number }) {
  const path = usePathname();
  const tab = (href: string, label: string, icon: React.ReactNode, on: boolean, badge = 0) => (
    <Link key={href} href={href} aria-current={on ? "page" : undefined}
      className={`relative flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold tracking-[-0.005em] transition active:scale-95 ${on ? "text-accent" : "text-ink-soft"}`}>
      <Icon d={icon} />
      {label}
      {badge > 0 && <span className="absolute top-0 left-1/2 ml-2 grid h-[16px] min-w-[16px] place-items-center rounded-full bg-amber-500 px-1 text-[10px] leading-none font-bold text-white ring-2 ring-white">{badge}</span>}
    </Link>
  );
  const claimsOn = path === "/" || (path.startsWith("/claims") && path !== "/claims/new");
  return (
    <nav aria-label="Menu" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 sm:hidden">
      {/* Nearly solid: page text scrolls underneath it, and a see-through bar would mix with it. */}
      <div className="card flex items-center rounded-[26px] bg-white/95 px-1.5 py-1">
        {tab("/", "Claims", I.claims, claimsOn)}
        {/* Subbies get just Claims, New claim and Profile; Rules and Team are for team admins only. */}
        {admin && tab("/profile", "Profile", I.profile, path.startsWith("/profile"))}
        <Link href="/claims/new" aria-label="New claim"
          className="mx-1 -mt-7 grid size-[60px] shrink-0 place-items-center rounded-full bg-accent text-white ring-4 ring-white/80 shadow-[0_10px_24px_-8px_rgba(45,108,223,0.85)] transition active:scale-95">
          <svg width="26" height="26" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </Link>
        {!admin && tab("/profile", "Profile", I.profile, path.startsWith("/profile"))}
        {admin && tab("/settings", "Rules", I.rules, path.startsWith("/settings"))}
        {admin && tab("/team", "Team", I.team, path.startsWith("/team"), waiting)}
      </div>
    </nav>
  );
}
