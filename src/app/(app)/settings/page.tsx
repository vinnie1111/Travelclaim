import { redirect } from "next/navigation";
import { getContext, getRoutes } from "@/lib/data";
import { factorMins } from "@/lib/engine";
import { saveRules, addRoute, deleteRoute } from "./actions";

const SOURCE: Record<string, string> = { reference: "Agreed", saved: "Added", tomtom: "TomTom traffic", estimated: "Estimated" };
const APPROX: Record<string, string> = { street: "TomTom traffic, from the street (rechecked)", suburb: "TomTom traffic, from the suburb centre (rechecked)" };

export default async function Settings() {
  const { supabase, profile, company } = await getContext();
  if (profile.role !== "admin") redirect("/");
  const r = company.rules;
  const routes = await getRoutes(supabase, company.id);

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
        {r.claimForm === "apr-form"
          ? <div><label className="label" htmlFor="max">Most legs on one form</label><input id="max" name="maxLegsPerForm" type="number" min="1" max="5" className="input" defaultValue={r.maxLegsPerForm} /></div>
          : <input type="hidden" name="maxLegsPerForm" value={r.maxLegsPerForm} />}
        <div className="sm:col-span-2">
          <label className="label" htmlFor="claimForm">Claim PDF</label>
          {r.hasPaperForm ? (
            <select id="claimForm" name="claimForm" className="input" defaultValue={r.claimForm}>
              <option value="report">TravelClaim travel report</option>
              <option value="apr-form">Your paper form (Additional Payment Request Form)</option>
            </select>
          ) : (
            <><input type="hidden" name="claimForm" value="report" /><p className="input flex items-center text-ink-soft">TravelClaim travel report</p></>
          )}
          <p className="muted mt-1 text-xs">What every new claim PDF looks like. Claims already saved keep their PDF.</p>
        </div>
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
          <p className="muted mt-1">Peak-traffic times. A claim uses {r.timeFactorPct}% of these. TomTom routes were looked up when a new leg first came up. Where the map could only find the street or suburb, the leg is rechecked each time it comes up and updates for everyone once the map finds the address. A leg query never changes a saved time: if approved, it only pays that one claim.</p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="eyebrow text-left">
              <tr><th className="p-3">Route</th><th className="p-3 text-right">km</th><th className="p-3 text-right">Peak</th><th className="p-3 text-right">Claimed</th><th className="p-3"></th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {routes.map(({ id, source, accuracy, route: x }) => {
                const label = (source === "tomtom" && APPROX[accuracy]) || SOURCE[source] || source;
                return (
                <tr key={id}>
                  <td className="p-3 text-sm">{x.from} {x.twoWay ? "↔" : "→"} {x.to}
                    <div className="text-xs text-ink-soft/60">{label}</div>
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
