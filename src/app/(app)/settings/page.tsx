import { redirect } from "next/navigation";
import { getContext, getRoutes } from "@/lib/data";
import { factorMins } from "@/lib/engine";
import { saveRules, addRoute, deleteRoute } from "./actions";

const SOURCE: Record<string, string> = { reference: "Agreed", saved: "Added", estimated: "Estimated" };

export default async function Settings() {
  const { supabase, profile, company } = await getContext();
  if (profile.role !== "admin") redirect("/");
  const r = company.rules;
  const routes = await getRoutes(supabase, company.id);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{company.name} rules</h1>
        <p className="muted">Applied to every claim for this company. Claims already saved keep the rules they were made with.</p>
      </div>

      <form action={saveRules} className="card grid gap-4 p-5 sm:grid-cols-2">
        <div><label className="label" htmlFor="free">Free minutes per leg</label><input id="free" name="freeMinsPerLeg" type="number" min="0" className="input" defaultValue={r.freeMinsPerLeg} /></div>
        <div><label className="label" htmlFor="rate">Pay per minute over that ($)</label><input id="rate" name="dollarsPerMin" type="number" min="0" step="0.01" className="input" defaultValue={(r.centsPerMin / 100).toFixed(2)} /></div>
        <div><label className="label" htmlFor="pct">Leg time, % of peak estimate</label><input id="pct" name="timeFactorPct" type="number" min="1" max="100" className="input" defaultValue={r.timeFactorPct} /></div>
        <div><label className="label" htmlFor="max">Most legs on one form</label><input id="max" name="maxLegsPerForm" type="number" min="1" max="5" className="input" defaultValue={r.maxLegsPerForm} /></div>
        <label className="flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" name="skipRectifications" defaultChecked={r.skipRectifications} className="size-4 accent-[#1d4ed8]" />
          <span>Don&apos;t pay travel for job or photo rectifications</span>
        </label>
        <button className="btn btn-primary sm:col-span-2">Save rules</button>
      </form>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Saved routes</h2>
          <p className="muted">Peak-traffic times. A claim uses {r.timeFactorPct}% of these. Estimated routes were worked out when a new leg first came up.</p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="p-3">Route</th><th className="p-3 text-right">km</th><th className="p-3 text-right">Peak</th><th className="p-3 text-right">Claimed</th><th className="p-3"></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {routes.map(({ id, source, route: x }) => (
                <tr key={id}>
                  <td className="p-3 text-sm">{x.from} {x.twoWay ? "↔" : "→"} {x.to}<div className="text-xs text-slate-400">{SOURCE[source] ?? source}</div></td>
                  <td className="p-3 text-right tabular-nums">{x.km}</td>
                  <td className="p-3 text-right tabular-nums">{x.peakMins}</td>
                  <td className="p-3 text-right tabular-nums">{factorMins(x.peakMins, r.timeFactorPct)}</td>
                  <td className="p-3 text-right">
                    <form action={deleteRoute}><input type="hidden" name="id" value={id} /><button className="text-sm text-slate-400 hover:text-red-600">Remove</button></form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form action={addRoute} className="card grid grid-cols-2 gap-3 p-4 sm:grid-cols-6">
          <input name="from" placeholder="From suburb" className="input sm:col-span-2" required />
          <input name="to" placeholder="To suburb" className="input sm:col-span-2" required />
          <input name="km" type="number" min="1" placeholder="km" className="input" required />
          <input name="peak" type="number" min="1" placeholder="Peak min" className="input" required />
          <label className="col-span-2 flex items-center gap-2 sm:col-span-3"><input type="checkbox" name="twoWay" className="size-4" /> Same both ways</label>
          <button className="btn col-span-2 sm:col-span-3">Add or update route</button>
        </form>
      </section>
    </div>
  );
}
