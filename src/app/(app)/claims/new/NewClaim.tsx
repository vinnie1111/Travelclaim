"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { computeClaim, type Route, type Rules, type Yard } from "@/lib/engine";
import Ledger from "@/components/Ledger";
import { addSheet, joinTo, settle, type Batch, type Day } from "@/lib/join-sheets";

const OK_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_SIDE = 7800; // Claude can't take images over 8000 px on a side (long scrolling screenshots)

/** Re-saves the picture as JPEG when it's big, very tall, or a format Claude can't read (e.g. iPhone HEIC photos). */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) {
    if (OK_TYPES.includes(file.type)) return file;
    throw new Error("That file isn't a picture this phone can open. Take a normal screenshot (side button + volume up) and try again.");
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  if (file.size < 3_500_000 && scale === 1 && OK_TYPES.includes(file.type)) return file;
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  for (const q of [0.88, 0.75, 0.6]) {
    const b = await new Promise<Blob | null>(ok => c.toBlob(ok, "image/jpeg", q));
    if (b && (b.size < 4_000_000 || q === 0.6)) return b;
  }
  return file;
}

async function call(url: string, init: RequestInit) {
  const res = await fetch(url, init).catch(() => {
    throw new Error("Couldn't reach TravelClaim. Check your signal (or keep the app open while it works) and try again.");
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Something went wrong. Try again.");
  return body;
}

const longDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export default function NewClaim({ routes, rules, yard }: { routes: Route[]; rules: Rules; yard: Yard }) {
  const router = useRouter();
  const [batch, setBatch] = useState<Batch>({ days: [], loose: [] });
  const { days, loose } = batch;
  const setDays = (f: (ds: Day[]) => Day[]) => setBatch(b => ({ ...b, days: f(b.days) }));
  const [otherDate, setOtherDate] = useState("");
  const [reading, setReading] = useState<{ n: number; of: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [savingAll, setSavingAll] = useState(false);

  const update = (id: number, patch: Partial<Day>) => setDays(ds => ds.map(d => (d.id === id ? { ...d, ...patch } : d)));
  const ready = (d: Day) => { const c = computeClaim(d.jobs, yard, routes, rules); return c.legs.length > 0 && !c.missing.length; };

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!files.length) return;
    setErrors([]);
    let added = false;
    for (let i = 0; i < files.length; i++) {
      setReading({ n: i + 1, of: files.length });
      try {
        const fd = new FormData();
        const blob = await shrink(files[i]);
        fd.append("file", blob, blob === files[i] ? files[i].name : "run-sheet.jpg");
        const out = await call("/api/run-sheet", { method: "POST", body: fd });
        if (out.added) added = true;
        // Same date as a day already picked: it's the rest of that run sheet, so join them.
        // No date (bottom half of a long list): joined to the day it overlaps with.
        const id = Date.now() + i;
        setBatch(b => addSheet(b, out.sheet, id, out.screenshotPath, out.existing));
      } catch (err) {
        setErrors(es => [...es, `${files.length > 1 ? `Screenshot ${i + 1} of ${files.length}: ` : ""}${(err as Error).message}`]);
      }
    }
    setBatch(b => settle(b, true)); // no overlap but only one day picked: it's that day
    setReading(null);
    if (added) router.refresh(); // new legs were saved: reload the route list
  }

  const open = days.filter(d => !d.savedId);
  const readyCount = open.filter(ready).length;

  async function saveEvery() {
    setSavingAll(true);
    for (const d of open.filter(ready)) {
      try {
        const out = await call("/api/claims", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ date: d.date, jobs: d.jobs, screenshotPath: d.shot }),
        });
        update(d.id, { savedId: out.id });
      } catch (err) { setErrors(es => [...es, `${longDate(d.date)}: ${(err as Error).message}`]); }
    }
    setSavingAll(false);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/" className="back">← Claims</Link>
        <h1 className="title mt-5">{days.length === 1 ? longDate(days[0].date) : "New claim"}</h1>
      </div>

      <label className={`card group flex cursor-pointer flex-col items-center gap-2 text-center outline-2 -outline-offset-8 outline-dashed outline-accent/25 transition ${days.length ? "px-5 py-6" : "px-6 py-12"} ${reading ? "pointer-events-none opacity-80" : "hover:outline-accent/60"}`}>
        <input type="file" accept="image/*" multiple className="sr-only" onChange={pick} disabled={!!reading || savingAll} />
        <span className={`mb-2 grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent ${reading ? "animate-pulse" : "transition group-hover:scale-105"}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 16V4M7 9l5-5 5 5M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
          </svg>
        </span>
        <span className="subtitle">
          {reading ? `Reading screenshot ${reading.n} of ${reading.of}…` : days.length ? "Add more screenshots" : "Choose run sheet screenshots"}
        </span>
        <span className="muted max-w-xs">
          {reading ? "About 10 to 30 seconds each. Keep the app open." : "Pick one or several. Each day becomes its own claim, and two screenshots of the same day are joined."}
        </span>
      </label>

      {errors.map((e, i) => <p key={i} className="error">{e}</p>)}

      {!reading && loose.map(l => (
        <div key={l.id} className="card space-y-3 p-4">
          <p><b>Which day is this screenshot?</b> <span className="muted">It has no date on it and none of its jobs match another screenshot ({l.jobs.map(j => j.jobNo).filter(Boolean).slice(0, 3).join(", ")}{l.jobs.length > 3 ? "…" : ""}).</span></p>
          <div className="flex flex-wrap gap-2">
            {open.map(d => (
              <button key={d.id} className="btn" onClick={() => setBatch(b => joinTo(b, l.id, d.id))}>{longDate(d.date)}</button>
            ))}
            <input type="date" className="input min-h-11 w-auto rounded-full py-1 text-[15px]" value={otherDate} max={new Date().toLocaleDateString("en-CA")}
              onChange={e => setOtherDate(e.target.value)} aria-label="Another day" />
            <button className="btn" disabled={!otherDate} onClick={() => {
              setBatch(b => addSheet({ ...b, loose: b.loose.filter(x => x.id !== l.id) }, { date: otherDate, jobs: l.jobs }, l.id, null, 0));
              setOtherDate("");
            }}>Use this date</button>
            <button className="btn" onClick={() => setBatch(b => ({ ...b, loose: b.loose.filter(x => x.id !== l.id) }))}>Remove</button>
          </div>
        </div>
      ))}

      {days.map(d => (
        <DayClaim key={d.id} day={d} multi={days.length > 1} routes={routes} rules={rules} yard={yard}
          onChange={patch => update(d.id, patch)} onRemove={() => setDays(ds => ds.filter(x => x.id !== d.id))} />
      ))}

      {open.length > 1 && (
        <div className="card sticky bottom-3 flex items-center justify-between gap-3 p-4">
          <span className="muted">{readyCount} of {open.length} days ready</span>
          <button className="btn btn-primary" onClick={saveEvery} disabled={savingAll || !!reading || !readyCount}>
            {savingAll ? "Saving…" : `Save all ${readyCount}`}
          </button>
        </div>
      )}
      {days.length > 1 && !open.length && <Link href="/" className="btn btn-primary w-full">Done, back to claims</Link>}
    </div>
  );
}

function DayClaim({ day, multi, routes, rules, yard, onChange, onRemove }: {
  day: Day; multi: boolean; routes: Route[]; rules: Rules; yard: Yard;
  onChange: (p: Partial<Day>) => void; onRemove: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"" | "estimating" | "saving">("");
  const [error, setError] = useState("");
  const claim = useMemo(() => computeClaim(day.jobs, yard, routes, rules), [day.jobs, yard, routes, rules]);
  const today = new Date().toLocaleDateString("en-CA");
  const unread = day.jobs.filter(j => !(j.address || j.suburb).trim()).length;

  async function estimate() {
    setError(""); setBusy("estimating");
    try {
      await call("/api/estimate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobs: day.jobs }) });
      router.refresh(); // reloads the saved route list
    } catch (err) { setError((err as Error).message); }
    setBusy("");
  }

  async function save() {
    setError(""); setBusy("saving");
    try {
      const out = await call("/api/claims", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ date: day.date, jobs: day.jobs, screenshotPath: day.shot }),
      });
      if (multi) { onChange({ savedId: out.id }); router.refresh(); setBusy(""); }
      else { router.push(`/claims/${out.id}`); router.refresh(); }
    } catch (err) { setError((err as Error).message); setBusy(""); }
  }

  if (day.savedId) {
    return (
      <div className="card flex items-center justify-between gap-3 p-4">
        <span><b>{longDate(day.date)}</b> <span className="muted">· saved</span></span>
        <Link href={`/claims/${day.savedId}`} className="btn">Open</Link>
      </div>
    );
  }

  return (
    <section className="space-y-3">
      {multi && <h2 className="subtitle">{longDate(day.date)}</h2>}
      <label className="muted flex flex-wrap items-center gap-2">
        Wrong day? Change it:
        <input type="date" className="input min-h-10 w-auto rounded-full py-1 text-[15px]" value={day.date} max={today}
          onChange={e => e.target.value && onChange({ date: e.target.value })} />
      </label>
      {day.shots > 1 && <p className="muted">Joined from {day.shots} screenshots of this day.</p>}
      {day.existing > 0 && <p className="note">You already have a claim for this day. Saving makes a second one.</p>}
      {day.date > today && <p className="note">That date is in the future. Check the date above is the day you worked.</p>}
      {unread > 0 && <p className="note">{unread} job{unread > 1 ? "s" : ""} on the screenshot had no readable address and {unread > 1 ? "were" : "was"} left out. If that&apos;s wrong, take a clearer screenshot and try again.</p>}
      {claim.legs.length === 0 ? (
        <p className="note">Every job on this run sheet is a rectification, so there is no travel claim for this day.</p>
      ) : (
        <Ledger claim={claim} />
      )}
      {claim.tooManyLegs && <p className="note">This day has more than {rules.maxLegsPerForm} legs, so the claim goes onto {Math.ceil(claim.legs.length / rules.maxLegsPerForm)} copies of the form (one PDF).</p>}
      {error && <p className="error">{error}</p>}
      <div className="flex flex-wrap gap-3">
        {claim.missing.length > 0 ? (
          <button className="btn btn-primary min-h-12 flex-1 text-base" onClick={estimate} disabled={!!busy}>
            {busy === "estimating" ? "Working out times…" : `Work out ${claim.missing.length} new leg${claim.missing.length > 1 ? "s" : ""}`}
          </button>
        ) : (
          claim.legs.length > 0 && (
            <button className="btn btn-primary min-h-12 flex-1 text-base" onClick={save} disabled={!!busy}>
              {busy === "saving" ? "Saving…" : multi ? "Save this day" : "Save claim and make PDF"}
            </button>
          )
        )}
        <button className="btn min-h-12" onClick={onRemove} disabled={!!busy}>{multi ? "Remove" : "Start again"}</button>
      </div>
      {claim.missing.length > 0 && <p className="muted">Couldn&apos;t work out these legs automatically. Tap the button to try again.</p>}
      {!claim.missing.length && claim.legs.some(l => l.check) && (
        <p className="note">
          A leg marked &ldquo;check&rdquo; couldn&apos;t be worked out for this exact street, so it uses another street&apos;s time in the same suburb.{" "}
          <button className="font-semibold underline" onClick={estimate} disabled={!!busy}>{busy === "estimating" ? "Working it out…" : "Work it out now"}</button>
        </p>
      )}
    </section>
  );
}
