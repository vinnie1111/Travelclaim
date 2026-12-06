import { dollars, type ClaimResult } from "@/lib/engine";

const TICK_NAMES: Record<string, string> = {
  install: "Install", dismantle: "Dismantle", platform: "Platform", guard_rail: "Guard rail", void: "Void", ground_up: "Ground up",
};

/** One claim, shown as a simple ledger: stops, then one line per leg, then the total. */
export default function Ledger({ claim }: { claim: ClaimResult }) {
  return (
    <div className="card divide-y divide-line">
      <section className="p-4">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Stops</h3>
        <ul className="space-y-1.5">
          {claim.stops.map((s, i) => (
            <li key={i + s.key} className="flex items-baseline justify-between gap-3 text-[15px]">
              <span>{s.address}</span>
              <span className="shrink-0 font-mono text-xs text-ink-soft">{s.jobNo}{s.jobs.length > 1 ? ` +${s.jobs.length - 1}` : ""}</span>
            </li>
          ))}
          {claim.skipped.map((j, i) => (
            <li key={"r" + i} className="flex items-baseline justify-between gap-3 text-[15px] text-ink-soft/60 line-through">
              <span>{j.address}</span><span className="shrink-0 text-xs no-underline">Rectification</span>
            </li>
          ))}
        </ul>
        {claim.ticks.length > 0 && (
          <p className="muted mt-3">{claim.ticks.map(t => TICK_NAMES[t] ?? t).join(" · ")}</p>
        )}
      </section>
      <section className="p-4">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Travel</h3>
        <table className="w-full text-[15px]">
          <tbody>
            {claim.legs.map((l, i) => (
              <tr key={i} className={l.mins == null ? "text-amber-700" : ""}>
                <td className="py-1 pr-2">{l.label}</td>
                <td className="whitespace-nowrap py-1 pl-2 text-right tabular-nums text-ink-soft">{l.km == null ? "" : `${l.km} km`}</td>
                <td className="w-20 whitespace-nowrap py-1 text-right tabular-nums">{l.mins == null ? "needs time" : `${l.mins} min`}</td>
                <td className={`w-12 py-1 text-right tabular-nums font-semibold ${l.plus ? "text-accent" : "text-ink-soft/60"}`}>
                  {l.plus == null ? "" : `+${l.plus}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="flex items-center justify-between p-4">
        <span className="muted">
          {claim.missing.length ? "Total once every leg has a time" : `${claim.totalMins} − ${claim.freeMins} = ${claim.paidMins} min`}
        </span>
        <span className="text-2xl font-bold tabular-nums">{claim.missing.length ? "…" : dollars(claim.amountCents)}</span>
      </section>
    </div>
  );
}
