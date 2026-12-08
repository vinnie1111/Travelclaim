"use client";
import { useActionState, useEffect, useRef } from "react";
import { invite, type LinkResult } from "./actions";
import ShareLink from "./ShareLink";

export default function InviteForm() {
  const [result, action, busy] = useActionState<LinkResult, FormData>(invite, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (result?.ok) form.current?.reset(); }, [result]);

  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="subtitle">Invite one person</h2>
        <p className="muted mt-1">Got their email? Make a personal link. They&apos;re in as soon as they choose a password, no approval needed.</p>
      </div>
      <form ref={form} action={action} className="space-y-4">
        <div>
          <label className="label" htmlFor="inv-email">Their email</label>
          <input id="inv-email" name="email" type="email" inputMode="email" autoComplete="off" required className="input" placeholder="name@example.com" />
        </div>
        <div>
          <label className="label" htmlFor="inv-name">Their name <span className="font-normal text-ink-soft/60">(optional)</span></label>
          <input id="inv-name" name="name" autoComplete="off" className="input" placeholder="e.g. Dan Kelly" />
        </div>
        {result && !result.ok && <p className="error">{result.error}</p>}
        <button className="btn btn-primary min-h-12 w-full text-base" disabled={busy}>{busy ? "Making invite…" : "Make invite link"}</button>
      </form>
      {result?.ok && <ShareLink email={result.email} link={result.link} fresh={result.fresh} />}
    </section>
  );
}
