"use client";
import { useActionState, useState } from "react";
import { deleteMyAccount, type DeleteResult } from "./account-actions";

/** "Delete my account" with a strong confirm: type DELETE, then press the red button. */
export default function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [result, action, busy] = useActionState<DeleteResult, FormData>(deleteMyAccount, null);
  return (
    <section className="card space-y-3 p-5 sm:p-6">
      <h2 className="subtitle">Delete my account</h2>
      <p className="muted">Removes your login, profile, signature, every claim and every claim form, for good. Save copies of any claims you still need first.</p>
      {!open ? (
        <button type="button" className="btn min-h-11 border-red-200 text-red-700 hover:bg-red-50" onClick={() => setOpen(true)}>Delete my account</button>
      ) : (
        <form action={action} className="space-y-3 rounded-2xl border border-red-200 bg-red-50/60 p-4">
          <p className="text-[15px] font-semibold text-red-800">This can&apos;t be undone.</p>
          <label className="label" htmlFor="del-confirm">Type DELETE to confirm</label>
          <input id="del-confirm" name="confirm" className="input" autoComplete="off" autoCapitalize="characters" value={typed} onChange={e => setTyped(e.target.value)} />
          {result?.error && <p className="error">{result.error}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn min-h-11 border-red-700 bg-red-700 text-white hover:bg-red-800 disabled:opacity-50" disabled={busy || typed.trim().toUpperCase() !== "DELETE"}>
              {busy ? "Deleting…" : "Delete everything"}
            </button>
            <button type="button" className="btn min-h-11" onClick={() => { setOpen(false); setTyped(""); }}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}
