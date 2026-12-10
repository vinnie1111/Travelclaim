"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { decideQuery } from "../claims/queries";

/** Approve or decline a leg query, for this one claim only. Decline can carry a short reason the contractor sees. */
export default function QueryDecide({ id }: { id: string }) {
  const router = useRouter();
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function go(approve: boolean) {
    setBusy(true);
    const r = await decideQuery(id, approve, note);
    setBusy(false);
    if (r.error) alert(r.error); else router.refresh();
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
    <div className="flex w-full gap-2">
      <button type="button" className="btn btn-sm btn-primary flex-1" disabled={busy} onClick={() => go(true)}>{busy ? "…" : "Approve"}</button>
      <button type="button" className="btn btn-sm flex-1" disabled={busy} onClick={() => setDeclining(true)}>Decline</button>
    </div>
  );
}
