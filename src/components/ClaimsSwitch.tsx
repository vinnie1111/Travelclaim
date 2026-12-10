import Link from "next/link";

/** Admins only: switch between their own claims and the office screen with the whole team's claims. */
export default function ClaimsSwitch({ team }: { team: boolean }) {
  const tab = (active: boolean) =>
    `flex-1 whitespace-nowrap rounded-full px-4 py-2 text-center text-[14px] font-semibold tracking-[-0.01em] transition ${active ? "bg-white text-ink shadow-[0_1px_2px_rgba(15,21,36,0.08),0_4px_10px_-4px_rgba(15,21,36,0.18)]" : "text-ink-soft hover:text-ink"}`;
  return (
    <nav aria-label="Whose claims" className="segment shrink-0 sm:w-[320px]">
      <Link href="/claims/team" className={tab(team)} aria-current={team ? "page" : undefined}>Team claims</Link>
      <Link href="/?mine=1" className={tab(!team)} aria-current={!team ? "page" : undefined}>My claims</Link>
    </nav>
  );
}
