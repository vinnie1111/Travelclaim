"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { createQuery, withdrawQuery } from "../queries";

/** Phone photos can be huge: re-save as a JPEG no bigger than 2000 px on a side. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) {
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    throw new Error("That file isn't a picture this phone can open. Take a screenshot and try again.");
  }
  const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return (await new Promise<Blob | null>(ok => c.toBlob(ok, "image/jpeg", 0.82))) ?? file;
}

type LegOption = { index: number; label: string; mins: number | null };

/** "Query a leg": the subbie says how many extra minutes a leg really took, what happened, and adds proof.
 *  The claim stays as it is; the office approves or declines the extra minutes. */
export default function QueryLeg({ claimId, userId, legs }: { claimId: string; userId: string; legs: LegOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [leg, setLeg] = useState<number>(-1);
  const [extra, setExtra] = useState("");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!open) return (
    <button type="button" className="btn col-span-2 min-h-12 text-base" onClick={() => setOpen(true)}>Query a leg</button>
  );

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (leg < 0) return setError("Pick the leg that took longer.");
    if (!(Number(extra) >= 1)) return setError("Enter how many extra minutes it took.");
    if (reason.trim().length < 3) return setError("Say what happened, e.g. crash on the Western Ring Rd.");
    if (!file) return setError("Add a picture as proof.");
    setBusy(true);
    try {
      const blob = await shrink(file);
      const path = `${userId}/${claimId}/${Date.now()}.jpg`;
      const { error: up } = await supabaseBrowser().storage.from("query-proof").upload(path, blob, { contentType: "image/jpeg" });
      if (up) throw new Error(/bucket/i.test(up.message)
        ? "One database step is still to do: run supabase/fix-11-leg-queries.sql in Supabase > SQL Editor."
        : "Couldn't upload the picture. Check your signal and try again.");
      const res = await createQuery({ claimId, legIndex: leg, extraMins: Number(extra), reason, proofPath: path });
      if (res.error) throw new Error(res.error);
      setOpen(false); setLeg(-1); setExtra(""); setReason(""); setFile(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={send} className="card col-span-2 space-y-4 p-5">
      <div>
        <h3 className="subtitle">Query a leg</h3>
        <p className="muted mt-1">Hit a big delay the saved time didn&apos;t know about? Tell the office. Your claim stays as it is until they approve the extra minutes.</p>
      </div>
      <div>
        <label className="label" htmlFor="q-leg">Which leg</label>
        <select id="q-leg" className="input" value={leg} onChange={e => setLeg(Number(e.target.value))}>
          <option value={-1}>Pick a leg</option>
          {legs.map(l => <option key={l.index} value={l.index}>{l.label}{l.mins != null ? ` (${l.mins} min)` : ""}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="q-extra">Extra minutes it took</label>
        <input id="q-extra" className="input" type="number" inputMode="numeric" min="1" max="300" placeholder="e.g. 25" value={extra} onChange={e => setExtra(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="q-why">What happened</label>
        <textarea id="q-why" className="input min-h-20" maxLength={500} placeholder="e.g. Truck rollover on the Western Ring Rd, sat still 25 min" value={reason} onChange={e => setReason(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="q-proof">Proof</label>
        <input id="q-proof" className="input" type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] ?? null)} />
        <p className="muted mt-1 text-xs">A screenshot of your Google Maps Timeline for that day, or a VicTraffic or news report of the delay.</p>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-primary min-h-12 flex-1 text-base" disabled={busy}>{busy ? "Sending…" : "Send query"}</button>
        <button type="button" className="btn min-h-12" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

export function WithdrawQuery({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="text-sm text-ink-soft/70 hover:text-red-600" disabled={busy}
      onClick={async () => { setBusy(true); const r = await withdrawQuery(id); setBusy(false); if (r.error) alert(r.error); else router.refresh(); }}>
      {busy ? "…" : "Withdraw"}
    </button>
  );
}
