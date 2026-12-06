"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { computeClaim, type Job, type Route, type Rules, type Yard } from "@/lib/engine";
import Ledger from "@/components/Ledger";

type Sheet = { date: string; jobs: Job[] };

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

export default function NewClaim({ routes, rules, yard }: { routes: Route[]; rules: Rules; yard: Yard }) {
  const router = useRouter();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [existing, setExisting] = useState(0);
  const [busy, setBusy] = useState<"" | "reading" | "estimating" | "saving">("");
  const [error, setError] = useState("");

  const claim = useMemo(() => (sheet ? computeClaim(sheet.jobs, yard, routes, rules) : null), [sheet, yard, routes, rules]);

  async function call(url: string, init: RequestInit) {
    const res = await fetch(url, init).catch(() => {
      throw new Error("Couldn't reach TravelClaim. Check your signal (or keep the app open while it works) and try again.");
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Something went wrong. Try again.");
    return body;
  }

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(""); setBusy("reading"); setSheet(null);
    try {
      const fd = new FormData();
      const blob = await shrink(file);
      fd.append("file", blob, blob === file ? file.name : "run-sheet.jpg");
      const out = await call("/api/run-sheet", { method: "POST", body: fd });
      setSheet(out.sheet); setShot(out.screenshotPath); setExisting(out.existing);
      if (out.added) router.refresh(); // new legs were saved: reload the route list
    } catch (err) { setError((err as Error).message); }
    setBusy("");
  }

  async function estimate() {
    setError(""); setBusy("estimating");
    try {
      await call("/api/estimate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobs: sheet!.jobs }) });
      router.refresh(); // reloads the saved route list
    } catch (err) { setError((err as Error).message); }
    setBusy("");
  }

  async function save() {
    setError(""); setBusy("saving");
    try {
      const out = await call("/api/claims", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ date: sheet!.date, jobs: sheet!.jobs, screenshotPath: shot }),
      });
      router.push(`/claims/${out.id}`);
      router.refresh();
    } catch (err) { setError((err as Error).message); setBusy(""); }
  }

  const today = new Date().toLocaleDateString("en-CA");
  const unread = sheet ? sheet.jobs.filter(j => !(j.address || j.suburb).trim()).length : 0;
  const future = !!sheet && sheet.date > today;
  const date = sheet && new Date(sheet.date + "T00:00:00").toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="space-y-5">
      <Link href="/" className="muted hover:text-accent">← Claims</Link>
      <h1 className="text-2xl font-bold tracking-tight">{date ?? "New claim"}</h1>
      {sheet && (
        <label className="muted flex flex-wrap items-center gap-2">
          Wrong day? Change it:
          <input type="date" className="input w-auto py-1" value={sheet.date} max={today}
            onChange={e => e.target.value && setSheet({ ...sheet, date: e.target.value })} />
        </label>
      )}

      {!sheet && (
        <label className={`card flex cursor-pointer flex-col items-center gap-2 border-dashed p-10 text-center ${busy ? "pointer-events-none opacity-70" : "hover:border-accent"}`}>
          <input type="file" accept="image/*" className="sr-only" onChange={pick} disabled={!!busy} />
          <span className="text-lg font-semibold">{busy === "reading" ? "Reading your run sheet…" : "Choose run sheet screenshot"}</span>
          <span className="muted">{busy === "reading" ? "This takes about 10 to 30 seconds." : "The end-of-day Manage Run Sheet page, all jobs showing."}</span>
        </label>
      )}

      {error && <p className="error">{error}</p>}

      {sheet && claim && (
        <>
          {existing > 0 && <p className="note">You already have a claim for this day. Saving makes a second one.</p>}
          {future && <p className="note">That date is in the future. Check the date above is the day you worked.</p>}
          {unread > 0 && <p className="note">{unread} job{unread > 1 ? "s" : ""} on the screenshot had no readable address and {unread > 1 ? "were" : "was"} left out. If that&apos;s wrong, take a clearer screenshot and start again.</p>}
          {claim.legs.length === 0 ? (
            <p className="note">Every job on this run sheet is a rectification, so there is no travel claim for this day.</p>
          ) : (
            <Ledger claim={claim} />
          )}
          {claim.tooManyLegs && <p className="note">This day has more than {rules.maxLegsPerForm} legs, so the claim goes onto {Math.ceil(claim.legs.length / rules.maxLegsPerForm)} copies of the form (one PDF).</p>}
          <div className="flex flex-wrap gap-3">
            {claim.missing.length > 0 ? (
              <button className="btn btn-primary flex-1" onClick={estimate} disabled={!!busy}>
                {busy === "estimating" ? "Working out times…" : `Work out ${claim.missing.length} new leg${claim.missing.length > 1 ? "s" : ""}`}
              </button>
            ) : (
              claim.legs.length > 0 && (
                <button className="btn btn-primary flex-1" onClick={save} disabled={!!busy}>
                  {busy === "saving" ? "Saving…" : "Save claim and make PDF"}
                </button>
              )
            )}
            <button className="btn" onClick={() => { setSheet(null); setError(""); }} disabled={!!busy}>Start again</button>
          </div>
          {claim.missing.length > 0 && (
            <p className="muted">Couldn&apos;t work out these legs automatically. Tap the button to try again.</p>
          )}
        </>
      )}
    </div>
  );
}
