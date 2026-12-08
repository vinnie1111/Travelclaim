"use client";
import { useActionState } from "react";
import { setClaimsEmail, type SaveResult } from "./actions";

/** Admin card: the one address every subbie's claims are emailed to. */
export default function ClaimsEmailCard({ current }: { current: string }) {
  const [result, action, busy] = useActionState<SaveResult, FormData>(setClaimsEmail, null);
  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="subtitle">Where claims are sent</h2>
        <p className="muted mt-1">Set it once for the whole team. When anyone taps Send, their claim is emailed here with a copy to them. Nobody has to pick Mail or type the address.</p>
      </div>
      <form action={action} className="space-y-4">
        <div>
          <label className="label" htmlFor="claims-email">Send claims to</label>
          <input id="claims-email" name="claims_email" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" autoComplete="off"
            defaultValue={current} className="input" placeholder="accounts@company.com.au" />
        </div>
        {result && <p className={result.ok ? "note" : "error"}>{result.text}</p>}
        <button className="btn btn-primary min-h-12 w-full text-base" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </form>
    </section>
  );
}
