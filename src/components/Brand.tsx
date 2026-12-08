/** TravelClaim logo + wordmark for the signed-out screens. */
export default function Brand() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="grid size-10 place-items-center rounded-2xl bg-white shadow-[0_6px_16px_-8px_rgba(15,21,36,0.35)]">
        <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><path d="M7 22l6-12 5 7 7-10" stroke="#2d6cdf" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
      <span className="font-display text-[22px] font-bold tracking-[-0.025em]">Travel<span className="text-accent">Claim</span></span>
    </span>
  );
}
