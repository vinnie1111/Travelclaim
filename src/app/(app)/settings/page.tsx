import { redirect } from "next/navigation";
import { getContext, getRoutes } from "@/lib/data";
import { factorMins } from "@/lib/engine";
import { saveRules, addRoute, deleteRoute, approveRoute } from "./actions";

const SOURCE: Record<string, string> = { reference: "Agreed", saved: "Added", approved: "Office approved", tomtom: "TomTom traffic", estimated: "Estimated" };
const APPROX: Record<string, string> = { street: "TomTom, from the street (number not on the map yet)", suburb: "TomTom, from the suburb centre (street not on the map yet)" };

export default async function Settings() {
  const { supabase, profile, company } = await getContext();
  if (profile.role !== "admin") redirect("/");
  const r = company.rules;
  const all = await getRoutes(supabase, company.id);
  // Legs timed from the street or suburb centre come first, for the office to check once.
  const needsCheck = (x: (typeof all)[number]) => x.source === "tomtom" && (x.accuracy === "street" || x.accuracy === "suburb");
  const routes = [...all.filter(needsCheck), ...all.filter(x => !needsCheck(x))];
  const toCheck = all.filter(needsCheck).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="title">Company rules</h1>
        <p className="muted mt-1.5">Applied to every claim for this company. Claims already saved keep the rules they were made with.</p>
      </div>

      <form action={saveRules} className="card grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
        <div><label className="label" htmlFor="free">Free minutes per leg</label><input id="free" name="freeMinsPerLeg" type="number" min="0" className="input" defaultValue={r.freeMinsPerLeg} /></div>
        <div><label className="label" htmlFor="rate">Pay per minute over that ($)</label><input id="rate" name="dollarsPerMin" type="number" min="0" step="0.01" className="input" defaultValue={(r.centsPerMin / 100).toFixed(2)} /></div>
        <div><label className="label" htmlFor="pct">Leg time, % of peak estimate</label><input id="pct" name="timeFactorPct" type="number" min="1" max="100" className="input" defaultValue={r.timeFactorPct} /></div>
        <div><label className="label" htmlFor="max">Most legs on one form</label><input id="max" name="maxLegsPerForm" type="number" min="1" max="5" className="input" defaultValue={r.maxLegsPerForm} /></div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="traffic">Traffic time for new legs</label>
          <input id="traffic" name="trafficTime" type="time" className="input" defaultValue={r.trafficTime} />
          <p className="muted mt-1 text-xs">New legs get real road km and TomTom&apos;s usual weekday traffic at this time.</p>
        </div>
        <label className="flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" name="skipRectifications" defaultChecked={r.skipRectifications} className="size-4 accent-accent" />
          <span>Don&apos;t pay travel for job or photo rectifications</span>
        </label>
        <button className="btn btn-primary sm:col-span-2">Save rules</button>
      </form>

      <section className="space-y-3">
        <div>
          <h2 className="subtitle">Saved routes</h2>
          <p className="muted mt-1">Peak-traffic times. A claim uses {r.timeFactorPct}% of these. TomTom routes were looked up when a new leg first came up.</p>
          {toCheck > 0 && <p className="note mt-2">{toCheck} leg{toCheck > 1 ? "s were" : " was"} timed from the street or suburb centre because the address isn&apos;t on the map yet. Claims still go through. Approve it once if it looks right, or set the real time below (same From and To) and it&apos;s fixed for everyone.</p>}
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="eyebrow text-left">
              <tr><th className="p-3">Route</th><th className="p-3 text-right">km</th><th className="p-3 text-right">Peak</th><th className="p-3 text-right">Claimed</th><th className="p-3"></th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {routes.map(({ id, source, accuracy, route: x }) => {
                const approx = source === "tomtom" && APPROX[accuracy];
                return (
                <tr key={id} className={approx ? "bg-amber-50/60" : ""}>
                  <td className="p-3 text-sm">{x.from} {x.twoWay ? "↔" : "→"} {x.to}
                    <div className={`text-xs ${approx ? "text-amber-700" : "text-ink-soft/60"}`}>{approx || (SOURCE[source] ?? source)}</div>
                    {approx && <form action={approveRoute} className="mt-1.5"><input type="hidden" name="id" value={id} /><button className="btn btn-sm">Approve</button></form>}
                  </td>
                  <td className="p-3 text-right tabular-nums">{x.km}</td>
                  <td className="p-3 text-right tabular-nums">{x.peakMins}</td>
                  <td className="p-3 text-right tabular-nums">{factorMins(x.peakMins, r.timeFactorPct)}</td>
                  <td className="p-3 text-right">
                    <form action={deleteRoute}><input type="hidden" name="id" value={id} /><button className="text-sm text-ink-soft/60 hover:text-red-600">Remove</button></form>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <form action={addRoute} className="card grid grid-cols-2 gap-3 p-4 sm:grid-cols-6">
          <input name="from" placeholder="From" className="input sm:col-span-2" required />
          <input name="to" placeholder="To" className="input sm:col-span-2" required />
          <input name="km" type="number" min="1" placeholder="km" className="input" required />
          <input name="peak" type="number" min="1" placeholder="Peak min" className="input" required />
          <label className="col-span-2 flex items-center gap-2 sm:col-span-3"><input type="checkbox" name="twoWay" className="size-4" /> Same both ways</label>
          <button className="btn col-span-2 sm:col-span-3">Add or update route</button>
        </form>
      </section>
    </div>
  );
}
