"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { computeClaim, dollars, type Job, type Route, type Rules, type Yard } from "@/lib/engine";
import Ledger from "@/components/Ledger";
import { addSheet, joinTo, settle, type Batch, type Day } from "@/lib/join-sheets";

const OK_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_SIDE = 7800; // Claude can't take images over 8000 px on a side (long scrolling screenshots)
const PHOTO_SIDE = 2800; // camera photos are 4000+ px: this keeps every row sharp but uploads fast on one bar of signal

/**
 * Re-saves the picture as JPEG when it's big, very tall, or a format Claude can't read (e.g. iPhone HEIC photos).
 * Camera photos are always re-saved: that also turns them the right way up (phones store "rotate me" as a tag Claude may not see).
 */
async function shrink(file: File, photo = false): Promise<Blob> {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) {
    if (OK_TYPES.includes(file.type)) return file;
    throw new Error(photo
      ? "That photo couldn't be opened. Take it again with the phone's normal camera."
      : "That file isn't a picture this phone can open. Take a normal screenshot (side button + volume up) and try again.");
  }
  const scale = Math.min(1, (photo ? PHOTO_SIDE : MAX_SIDE) / Math.max(img.width, img.height));
  if (!photo && file.size < 3_500_000 && scale === 1 && OK_TYPES.includes(file.type)) return file;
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

/** One of the person's saved claims, so a day that already has one can offer "Replace the old claim". */
export type Existing = { id: string; date: string; cents: number; sentAt: string | null; paidAt: string | null; canReplace: boolean };

const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Melbourne" });

/** The saved claim this day will replace ("" = save as a new claim). Default: the newest one for that date that isn't paid. */
function replaceTarget(day: Day, existing: Existing[]) {
  const olds = existing.filter(e => e.date === day.date);
  if (day.replace !== undefined && (day.replace === "" || olds.some(o => o.id === day.replace && !o.paidAt && o.canReplace))) return day.replace;
  return olds.find(o => !o.paidAt && o.canReplace)?.id ?? "";
}

const longDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** A made-up run sheet for the "Try the demo" sandbox, where uploads are switched off. */
export type Sample = { label: string; date: string; jobs: Job[] };

export default function NewClaim({ routes, rules, yard, existing = [], home = "/", samples }: { routes: Route[]; rules: Rules; yard: Yard; existing?: Existing[]; home?: string; samples?: Sample[] }) {
  const router = useRouter();
  const [batch, setBatch] = useState<Batch>({ days: [], loose: [] });
  const { days, loose } = batch;
  const setDays = (f: (ds: Day[]) => Day[]) => setBatch(b => ({ ...b, days: f(b.days) }));
  const [otherDate, setOtherDate] = useState("");
  const [reading, setReading] = useState<{ n: number; of: number; photo: boolean } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [notes, setNotes] = useState<string[]>([]); // e.g. "some rows hard to read" on a photo
  const [savingAll, setSavingAll] = useState(false);

  const update = (id: number, patch: Partial<Day>) => setDays(ds => ds.map(d => (d.id === id ? { ...d, ...patch } : d)));
  const ready = (d: Day) => { const c = computeClaim(d.jobs, yard, routes, rules); return c.legs.length > 0 && !c.missing.length && !c.legs.some(l => l.check); };

  async function pick(e: React.ChangeEvent<HTMLInputElement>, photo = false) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!files.length) return;
    setErrors([]); setNotes([]);
    let added = false;
    const word = photo ? "Photo" : "Screenshot";
    const label = (i: number) => (files.length > 1 ? `${word} ${i + 1} of ${files.length}: ` : "");
    for (let i = 0; i < files.length; i++) {
      setReading({ n: i + 1, of: files.length, photo });
      try {
        const fd = new FormData();
        const blob = await shrink(files[i], photo);
        fd.append("file", blob, blob === files[i] ? files[i].name : "run-sheet.jpg");
        fd.append("source", photo ? "photo" : "screenshot");
        const out = await call("/api/run-sheet", { method: "POST", body: fd });
        if (out.added) added = true;
        if (out.unclear) setNotes(ns => [...ns, `${label(i)}${out.unclear} Check the jobs below match the run sheet. If any are wrong or missing, ${photo ? "retake the photo" : "take a clearer screenshot"}.`]);
        // Same date as a day already picked: it's the rest of that run sheet, so join them.
        // No date (bottom half of a long list): joined to the day it overlaps with.
        const id = Date.now() + i;
        setBatch(b => addSheet(b, out.sheet, id, out.screenshotPath, out.existing));
      } catch (err) {
        setErrors(es => [...es, `${label(i)}${(err as Error).message}`]);
      }
    }
    setBatch(b => settle(b, true)); // no overlap but only one day picked: it's that day
    setReading(null);
    if (added) router.refresh(); // new legs were saved: reload the route list
  }

  // Demo: "reads" a sample run sheet (no upload, no Claude) so the visitor sees the same steps.
  async function pickSample(s: Sample) {
    setErrors([]); setNotes([]);
    setReading({ n: 1, of: 1, photo: false });
    await new Promise(ok => setTimeout(ok, 1400));
    setBatch(b => settle(addSheet(b, { date: s.date, jobs: s.jobs }, Date.now(), null, existing.filter(e => e.date === s.date).length), true));
    setReading(null);
  }

  const open = days.filter(d => !d.savedId);
  const readyCount = open.filter(ready).length;

  async function saveEvery() {
    setSavingAll(true);
    for (const d of open.filter(ready)) {
      try {
        const out = await call("/api/claims", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ date: d.date, jobs: d.jobs, screenshotPath: d.shot, replaceId: replaceTarget(d, existing) || undefined }),
        });
        update(d.id, { savedId: out.id, replaced: !!out.replaced });
      } catch (err) { setErrors(es => [...es, `${longDate(d.date)}: ${(err as Error).message}`]); }
    }
    setSavingAll(false);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href={home} className="back">← Claims</Link>
        <h1 className="title mt-5">{days.length === 1 ? longDate(days[0].date) : "New claim"}</h1>
      </div>

      <div className={`card space-y-4 outline-2 -outline-offset-8 outline-dashed outline-accent/25 ${days.length ? "px-5 py-5" : "px-5 py-8"}`}>
        {reading ? (
          <div className="flex flex-col items-center gap-2 py-4 text-center" role="status">
            <span className="mb-2 grid size-12 animate-pulse place-items-center rounded-2xl bg-accent-soft text-accent">{reading.photo ? <CameraIcon /> : <UploadIcon />}</span>
            <span className="subtitle">Reading {reading.photo ? "photo" : "screenshot"}{reading.of > 1 ? ` ${reading.n} of ${reading.of}` : ""}…</span>
            <span className="muted max-w-xs">About 10 to 30 seconds{reading.of > 1 ? " each" : ""}. Keep the app open.</span>
          </div>
        ) : (
          <>
            {samples ? (
              <div className="space-y-3">
                <div className="space-y-1 text-center">
                  <p className="subtitle">Pick a sample run sheet</p>
                  <p className="muted mx-auto max-w-xs">In your own portal, contractors add a screenshot or a photo of their run sheet here. Uploads are off in the demo.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {samples.map(s => (
                    <button key={s.label} type="button" onClick={() => pickSample(s)} disabled={savingAll}
                      className="btn h-auto min-h-16 flex-col items-start gap-0.5 rounded-2xl px-4 py-3 text-left whitespace-normal">
                      <span className="flex items-center gap-2"><UploadIcon /> {s.label}</span>
                      <span className="text-[13px] font-normal text-ink-soft">{s.jobs.length} jobs · {[...new Set(s.jobs.map(j => j.suburb))].join(", ")}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : <>
            {!days.length && (
              <div className="space-y-1 text-center">
                <p className="subtitle">Add your run sheet</p>
                <p className="muted mx-auto max-w-xs">Using the portal on an iPad or computer? Take a photo of the screen. On your phone? Pick screenshots.</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className={`btn btn-primary min-h-14 cursor-pointer gap-2 px-3 text-base ${savingAll ? "pointer-events-none opacity-60" : ""}`}>
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => pick(e, true)} disabled={savingAll} />
                <CameraIcon /> {days.length ? "Another photo" : "Take photo"}
              </label>
              <label className={`btn min-h-14 cursor-pointer gap-2 px-3 text-base ${savingAll ? "pointer-events-none opacity-60" : ""}`}>
                <input type="file" accept="image/*" multiple className="sr-only" onChange={e => pick(e)} disabled={savingAll} />
                <UploadIcon /> Screenshots
              </label>
            </div>
            <p className="muted text-center text-[13px] leading-snug">
              <b className="text-ink">Photo tips:</b> hold the phone square to the screen, fill the frame with the jobs, tilt a little to dodge glare, hold steady.
              {days.length ? " If the jobs don't all fit, scroll and take another: they join up." : ""}
            </p>
            </>}
          </>
        )}
      </div>

      {errors.map((e, i) => <p key={i} className="error">{e}</p>)}
      {!reading && notes.map((n, i) => <p key={i} className="note">{n}</p>)}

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
        <DayClaim key={d.id} day={d} multi={days.length > 1} routes={routes} rules={rules} yard={yard} existing={existing}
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
      {days.length > 1 && !open.length && <Link href={home} className="btn btn-primary w-full">Done, back to claims</Link>}
    </div>
  );
}

function CameraIcon() {
  return (
    <svg className="shrink-0" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg className="shrink-0" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4M7 9l5-5 5 5M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  );
}

function DayClaim({ day, multi, routes, rules, yard, existing, onChange, onRemove }: {
  day: Day; multi: boolean; routes: Route[]; rules: Rules; yard: Yard; existing: Existing[];
  onChange: (p: Partial<Day>) => void; onRemove: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"" | "estimating" | "saving">("");
  const [error, setError] = useState("");
  const claim = useMemo(() => computeClaim(day.jobs, yard, routes, rules), [day.jobs, yard, routes, rules]);
  const checks = claim.legs.filter(l => l.check).length;
  const today = new Date().toLocaleDateString("en-CA");
  const unread = day.jobs.filter(j => !(j.address || j.suburb).trim()).length;
  const olds = existing.filter(e => e.date === day.date);
  const target = replaceTarget(day, existing);
  const old = olds.find(o => o.id === target);

  async function estimate() {
    setError(""); setBusy("estimating");
    try {
      await call("/api/estimate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobs: day.jobs, date: day.date }) });
      router.refresh(); // reloads the saved route list
    } catch (err) { setError((err as Error).message); }
    setBusy("");
  }

  async function save() {
    setError(""); setBusy("saving");
    try {
      const out = await call("/api/claims", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ date: day.date, jobs: day.jobs, screenshotPath: day.shot, replaceId: target || undefined }),
      });
      if (multi) { onChange({ savedId: out.id, replaced: !!out.replaced }); router.refresh(); setBusy(""); }
      else { router.push(`/claims/${out.id}`); router.refresh(); }
    } catch (err) { setError((err as Error).message); setBusy(""); }
  }

  if (day.savedId) {
    return (
      <div className="card flex items-center justify-between gap-3 p-4">
        <span><b>{longDate(day.date)}</b> <span className="muted">· {day.replaced ? "replaced the old claim" : "saved"}</span></span>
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
      {olds.length > 0 && <ReplaceChoice olds={olds} target={target} onPick={id => onChange({ replace: id })} />}
      {day.date > today && <p className="note">That date is in the future. Check the date above is the day you worked.</p>}
      {unread > 0 && <p className="note">{unread} job{unread > 1 ? "s" : ""} on the screenshot had no readable address and {unread > 1 ? "were" : "was"} left out. If that&apos;s wrong, take a clearer photo or screenshot and try again.</p>}
      {claim.legs.length === 0 ? (
        <p className="note">Every job on this run sheet is a rectification, so there is no travel claim for this day.</p>
      ) : (
        <Ledger claim={claim} />
      )}
      {claim.tooManyLegs && rules.claimForm === "apr-form" && <p className="note">This day has more than {rules.maxLegsPerForm} legs, so the claim goes onto {Math.ceil(claim.legs.length / rules.maxLegsPerForm)} copies of the form (one PDF).</p>}
      {error && <p className="error">{error}</p>}
      <div className="flex flex-wrap gap-3">
        {claim.missing.length > 0 || checks > 0 ? (
          <button className="btn btn-primary min-h-12 flex-1 text-base" onClick={estimate} disabled={!!busy}>
            {busy === "estimating" ? "Working out times…" : `Work out ${claim.missing.length + checks} leg${claim.missing.length + checks > 1 ? "s" : ""}`}
          </button>
        ) : (
          claim.legs.length > 0 && (
            <button className="btn btn-primary min-h-12 flex-1 text-base" onClick={save} disabled={!!busy}>
              {busy === "saving" ? "Saving…" : old ? (multi ? "Replace this day" : "Replace old claim and make PDF") : multi ? "Save this day" : "Save claim and make PDF"}
            </button>
          )
        )}
        <button className="btn min-h-12" onClick={onRemove} disabled={!!busy}>{multi ? "Remove" : "Start again"}</button>
      </div>
      {claim.missing.length > 0 && <p className="muted">Couldn&apos;t work out these legs automatically. Tap the button to try again.</p>}
      {!claim.missing.length && checks > 0 && (
        <p className="note">
          A leg marked &ldquo;check&rdquo; couldn&apos;t be worked out for this exact street yet, so it&apos;s borrowing another street&apos;s time.
          Tap &ldquo;Work out&rdquo; to get the real time before saving.
        </p>
      )}
    </section>
  );
}

/** Shown when the person already has a claim for this date: replace it (the default), or keep both. */
function ReplaceChoice({ olds, target, onPick }: { olds: Existing[]; target: string; onPick: (id: string) => void }) {
  const old = olds.find(o => o.id === target);
  const paid = olds.filter(o => o.paidAt);
  const status = (o: Existing) => (o.paidAt ? `Paid ${shortDay(o.paidAt)}` : o.sentAt ? `Sent ${shortDay(o.sentAt)}` : "Not sent yet");
  const option = (id: string, title: string, sub: string, disabled = false) => (
    <label key={id || "new"} className={`flex items-start gap-3 rounded-2xl px-3 py-3 transition ${disabled ? "opacity-55" : "cursor-pointer"} ${target === id && !disabled ? "bg-accent-soft" : ""}`}>
      <input type="radio" name="replace" className="mt-1 size-4 accent-[var(--color-accent)]" checked={target === id && !disabled} disabled={disabled} onChange={() => onPick(id)} />
      <span className="space-y-0.5">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-ink-soft">{sub}</span>
      </span>
    </label>
  );
  return (
    <fieldset className="card space-y-1 p-2">
      <legend className="sr-only">Replace the old claim or keep both</legend>
      <p className="px-3 pb-1 pt-2 font-semibold">You already have {olds.length > 1 ? `${olds.length} claims` : "a claim"} for this day</p>
      {olds.map(o => option(o.id,
        olds.length > 1 ? `Replace the ${dollars(o.cents)} claim` : "Replace the old claim",
        o.paidAt ? `${dollars(o.cents)} · ${status(o)}. Move it back to unpaid first to replace it.`
          : !o.canReplace ? `${dollars(o.cents)} · One database step first: run supabase/fix-09-edit-claims.sql.`
          : `${olds.length > 1 ? "" : `${dollars(o.cents)} · `}${status(o)}. The new run sheet takes its place.`,
        !!o.paidAt || !o.canReplace))}
      {option("", "Save as a second claim", "Only if this is a separate run on the same day.")}
      {old?.sentAt && (
        <p className="note mx-1 mb-1 mt-2">
          The old claim was already sent on {shortDay(old.sentAt)}. After replacing, tap <b>Send correction</b> and the office gets the new one marked CORRECTED.
        </p>
      )}
      {!old && paid.length > 0 && (
        <p className="note mx-1 mb-1 mt-2">Your claim for this day is already paid. Only save a second claim if this really is a separate run.</p>
      )}
    </fieldset>
  );
}
