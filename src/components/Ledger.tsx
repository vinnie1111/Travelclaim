import { dollars, type ClaimResult } from "@/lib/engine";

const TICK_NAMES: Record<string, string> = {
  install: "Install", dismantle: "Dismantle", platform: "Platform", guard_rail: "Guard rail", void: "Void", ground_up: "Ground up",
};

/** One claim, shown as a simple ledger: stops, then one line per leg, then the total. */
export default function Ledger({ claim }: { claim: ClaimResult }) {
  return (
    <div className="card divide-y divide-line/70">
      <section className="px-5 py-4">
        <h3 className="eyebrow mb-3">Stops</h3>
        <ol className="space-y-3">
          {claim.stops.map((s, i) => (
            <li key={i + s.key} className="flex gap-3">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-bold text-accent tabular-nums">{i + 1}</span>
              <div className="min-w-0">
                <div className="text-[15px] leading-snug">{s.address}</div>
                <div className="mt-0.5 font-mono text-[11.5px] tracking-tight text-ink-soft">{s.jobNo}{s.jobs.length > 1 ? ` +${s.jobs.length - 1} more` : ""}</div>
              </div>
            </li>
          ))}
          {claim.skipped.map((j, i) => (
            <li key={"r" + i} className="flex gap-3 text-ink-soft/60">
              <span className="mt-0.5 size-5 shrink-0" />
              <div className="min-w-0 text-[15px] leading-snug"><span className="line-through">{j.address}</span> <span className="text-xs">· Rectification, not billed</span></div>
            </li>
          ))}
        </ol>
        {claim.ticks.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {claim.ticks.map(t => <span key={t} className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[12.5px] font-medium text-ink-soft">{TICK_NAMES[t] ?? t}</span>)}
          </div>
        )}
      </section>
      <section className="px-5 py-4">
        <h3 className="eyebrow mb-1">Travel</h3>
        <ul className="divide-y divide-line/50">
          {claim.legs.map((l, i) => (
            <li key={i} className={`flex items-center gap-3 py-2.5 ${l.mins == null || l.check ? "text-amber-700" : ""}`}>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] leading-snug">{l.label}</div>
                <div className={`mt-0.5 text-[13px] tabular-nums ${l.mins == null || l.check ? "" : "text-ink-soft"}`}>
                  {l.km == null ? "" : `${l.km} km · `}{l.mins == null ? "needs a time" : `${l.mins} min`}{l.check ? " · check: time from another street" : ""}
                </div>
                {l.approx && !l.check && (
                  <div className="mt-0.5 text-[12.5px] text-amber-700">
                    {l.approx === "street" ? "Timed from the street: this house number isn't on the map yet" : "Timed from the suburb centre: this street isn't on the map yet"}
                  </div>
                )}
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[14px] font-semibold tabular-nums ${l.plus ? "bg-accent-soft text-accent" : "text-ink-soft/50"}`}>
                {l.plus == null ? "" : `+${l.plus}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex items-end justify-between gap-3 rounded-b-3xl bg-[#f7f9fc]/80 px-5 py-4">
        <div>
          <div className="eyebrow">Claim total</div>
          <div className="muted mt-0.5 tabular-nums">
            {claim.missing.length ? "Once every leg has a time" : `${claim.totalMins} − ${claim.freeMins} = ${claim.paidMins} min`}
          </div>
        </div>
        <span className="money text-[32px] leading-none">{claim.missing.length ? "…" : dollars(claim.amountCents)}</span>
      </section>
    </div>
  );
}
