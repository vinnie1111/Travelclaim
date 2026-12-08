"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { computeClaim, type Job, type Route, type Rules, type Yard } from "@/lib/engine";
import Ledger from "@/components/Ledger";

async function call(url: string, init: RequestInit) {
  const res = await fetch(url, init).catch(() => { throw new Error("Couldn't reach TravelClaim. Check your signal and try again."); });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Something went wrong. Try again.");
  return body;
}

const Arrow = ({ up }: { up?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d={up ? "M8 13V3M4 7l4-4 4 4" : "M8 3v10M4 9l4 4 4-4"} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/**
 * Change a saved claim: the work date, which jobs are billed, and the order of stops.
 * Leg times can't be typed: they still come only from saved routes (or a "Work out" estimate that gets saved).
 */
export default function EditClaim({ id, date: firstDate, jobs: firstJobs, sentOn, routes, rules, yard }: {
  id: string; date: string; jobs: Job[]; sentOn: string | null; routes: Route[]; rules: Rules; yard: Yard;
}) {
  const router = useRouter();
  const [date, setDate] = useState(firstDate);
  const [jobs, setJobs] = useState(firstJobs);
  const [busy, setBusy] = useState<"" | "estimating" | "saving">("");
  const [error, setError] = useState("");
  const claim = useMemo(() => computeClaim(jobs, yard, routes, rules), [jobs, yard, routes, rules]);
  const checks = claim.legs.filter(l => l.check).length;
  const today = new Date().toLocaleDateString("en-CA");
  const touched = date !== firstDate || JSON.stringify(jobs) !== JSON.stringify(firstJobs);

  const move = (i: number, by: number) => setJobs(js => {
    const n = [...js], j = i + by; if (j < 0 || j >= n.length) return js;
    [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  const toggle = (i: number) => setJobs(js => js.map((x, k) => (k === i ? { ...x, rectification: !x.rectification } : x)));

  async function estimate() {
    setError(""); setBusy("estimating");
    try {
      await call("/api/estimate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobs }) });
      router.refresh();
    } catch (e) { setError((e as Error).message); }
    setBusy("");
  }
  async function save() {
    setError(""); setBusy("saving");
    try {
      await call(`/api/claims/${id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, jobs }) });
      router.push(`/claims/${id}`); router.refresh();
    } catch (e) { setError((e as Error).message); setBusy(""); }
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href={`/claims/${id}`} className="back">← Back without saving</Link>
        <h1 className="title mt-5">Edit claim</h1>
        <p className="muted mt-1.5">Fix the date, leave a job off, or change the order. Drive times still come from your company&apos;s saved routes.</p>
      </div>
      {sentOn && <p className="note">This claim was sent on {sentOn}. After you save, tap <b>Send correction</b> so the office gets the new version, marked as replacing the old one.</p>}

      <section className="card space-y-4 p-5">
        <label className="block">
          <span className="label">Date of work</span>
          <input type="date" className="input" value={date} max={today} onChange={e => e.target.value && setDate(e.target.value)} />
        </label>
        <div>
          <h2 className="eyebrow mb-2">Jobs, in run sheet order</h2>
          <ol className="divide-y divide-line/70 rounded-2xl border border-line/70">
            {jobs.map((j, i) => (
              <li key={i} className={`flex items-center gap-2 px-3 py-3 ${j.rectification ? "opacity-60" : ""}`}>
                <div className="flex flex-col gap-1">
                  <button type="button" className="btn btn-icon size-8 min-h-0" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><Arrow up /></button>
                  <button type="button" className="btn btn-icon size-8 min-h-0" onClick={() => move(i, 1)} disabled={i === jobs.length - 1} aria-label="Move down"><Arrow /></button>
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`text-[15px] leading-snug ${j.rectification ? "line-through" : ""}`}>{j.address || j.suburb}</div>
                  <div className="mt-0.5 truncate font-mono text-[11.5px] text-ink-soft">{j.jobNo}{j.builder ? ` · ${j.builder}` : ""}</div>
                </div>
                <button type="button" onClick={() => toggle(i)} aria-pressed={!j.rectification}
                  className={`btn btn-sm shrink-0 ${j.rectification ? "" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>
                  {j.rectification ? "Left off" : "Billed"}
                </button>
              </li>
            ))}
          </ol>
          <p className="muted mt-2">Tap Billed to leave a job off (for example a rectification). Tap again to put it back.</p>
        </div>
      </section>

      {claim.legs.length === 0
        ? <p className="note">Every job is left off, so there would be no travel claim for this day.</p>
        : <Ledger claim={claim} />}
      {error && <p className="error">{error}</p>}
      {claim.missing.length > 0 || checks > 0 ? (
        <button className="btn btn-primary min-h-12 w-full text-base" onClick={estimate} disabled={!!busy}>
          {busy === "estimating" ? "Working out times…" : `Work out ${claim.missing.length + checks} leg${claim.missing.length + checks > 1 ? "s" : ""}`}
        </button>
      ) : (
        <button className="btn btn-primary min-h-12 w-full text-base" onClick={save} disabled={!!busy || !touched || !claim.legs.length}>
          {busy === "saving" ? "Saving…" : "Save changes and make new PDF"}
        </button>
      )}
      <p className="muted text-center">Wrong run sheet altogether? Delete this claim and make a new one from the right screenshot.</p>
    </div>
  );
}
