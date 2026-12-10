"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { decideQuery } from "../claims/queries";

/** Approve or decline a leg query. Decline can carry a short reason the subbie sees. */
export default function QueryDecide({ id }: { id: string }) {
  const router = useRouter();
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [forAll, setForAll] = useState(false);
  async function go(approve: boolean) {
    setBusy(true);
    const r = await decideQuery(id, approve, note, approve && forAll);
    setBusy(false);
    if (r.error) alert(r.error); else { if ("warning" in r && r.warning) alert(r.warning); router.refresh(); }
  }
  return declining ? (
    <div className="flex w-full flex-col gap-2">
      <input className="input" placeholder="Reason (the contractor sees this)" value={note} maxLength={300} onChange={e => setNote(e.target.value)} />
      <div className="flex gap-2">
        <button type="button" className="btn btn-sm btn-danger flex-1" disabled={busy} onClick={() => go(false)}>Decline</button>
        <button type="button" className="btn btn-sm flex-1" disabled={busy} onClick={() => setDeclining(false)}>Back</button>
      </div>
    </div>
  ) : (
    <div className="w-full space-y-2">
    <label className="flex items-start gap-2 text-sm text-ink-soft">
      <input type="checkbox" className="mt-0.5 size-4 accent-accent" checked={forAll} onChange={e => setForAll(e.target.checked)} />
      <span>Make this the usual time for this leg, for everyone. Tick it if the map had the street wrong. Leave it for a one-off delay like a crash.</span>
    </label>
    <div className="flex w-full gap-2">
      <button type="button" className="btn btn-sm btn-primary flex-1" disabled={busy} onClick={() => go(true)}>{busy ? "…" : "Approve"}</button>
      <button type="button" className="btn btn-sm flex-1" disabled={busy} onClick={() => setDeclining(true)}>Decline</button>
    </div>
    </div>
  );
}
