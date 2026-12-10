import type { Metadata } from "next";
import Brand from "@/components/Brand";
import LegalLinks from "@/components/LegalLinks";
import OpenDemo from "./OpenDemo";

export const metadata: Metadata = {
  title: "Try the TravelClaim demo",
  description: "See TravelClaim as the office and as a contractor, with a made-up team and four weeks of claims.",
  robots: { index: false, follow: false },
};

const TRY = [
  ["Every contractor's claims, week by week", "Totals per person and per day. Tap any claim for its PDF."],
  ["A leg query waiting for you", "A contractor sat in a crash and sent proof. Approve or decline it on Team."],
  ["Switch to a contractor", "See their side, then make a claim from a sample run sheet in seconds."],
] as const;

/** Public page for companies who want to look around before talking. The button makes a private demo company. */
export default async function TryDemo({ searchParams }: { searchParams: Promise<{ left?: string }> }) {
  const { left } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-7"><a href="/welcome"><Brand /></a></div>
      {left && <p className="note mb-5">Demo closed and deleted. Open a fresh one any time.</p>}
      <p className="eyebrow">Live demo</p>
      <h1 className="title mt-2">See TravelClaim with a made-up team</h1>
      <p className="muted mt-3 text-[15px]">
        You&apos;ll be the office at <b className="text-ink">Demo Scaffolding Co</b>, with four contractors and four weeks of travel claims.
        No sign-up needed.
      </p>
      <ul className="card mt-6 space-y-4 p-5">
        {TRY.map(([head, sub], i) => (
          <li key={head} className="flex gap-3.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-[13px] font-bold text-accent">{i + 1}</span>
            <span>
              <span className="block font-semibold tracking-[-0.01em]">{head}</span>
              <span className="muted block">{sub}</span>
            </span>
          </li>
        ))}
      </ul>
      <OpenDemo />
      <p className="muted mt-4 text-center text-[13px] leading-snug">
        Everything in the demo is made up and private to you. Nothing is emailed, and it deletes itself after 24 hours.
      </p>
      <LegalLinks className="mt-8" />
    </main>
  );
}
