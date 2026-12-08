"use client";
import { useActionState, useState } from "react";
import { join, type JoinResult } from "./actions";
import AgreeBox from "@/components/AgreeBox";

export default function JoinForm({ code }: { code: string }) {
  const [result, action, busy] = useActionState<JoinResult, FormData>(join, null);
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="card space-y-4 p-5 sm:p-6">
      <input type="hidden" name="code" value={code} />
      <div>
        <label className="label" htmlFor="j-name">Your name</label>
        <input id="j-name" name="name" className="input" autoComplete="name" required placeholder="e.g. Dan Kelly" />
      </div>
      <div>
        <label className="label" htmlFor="j-email">Email</label>
        <input id="j-email" name="email" type="email" inputMode="email" className="input" autoComplete="email" required />
        <p className="mt-1.5 text-xs text-ink-soft">You&apos;ll sign in with this. We don&apos;t send you emails.</p>
      </div>
      <div>
        <label className="label" htmlFor="j-pw">Choose a password</label>
        <div className="relative">
          <input id="j-pw" name="password" type={show ? "text" : "password"} className="input pr-16" autoComplete="new-password" required minLength={8} />
          <button type="button" onClick={() => setShow(s => !s)} className="absolute inset-y-0 right-2 px-2 text-sm font-semibold text-accent">{show ? "Hide" : "Show"}</button>
        </div>
        <p className="mt-1.5 text-xs text-ink-soft">At least 8 characters.</p>
      </div>
      <AgreeBox />
      {result?.error && <p className="error">{result.error}</p>}
      <button className="btn btn-primary mt-2 min-h-12 w-full text-base" disabled={busy}>{busy ? "Creating your login…" : "Join"}</button>
    </form>
  );
}
