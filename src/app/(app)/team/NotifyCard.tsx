"use client";
import { useState, useTransition } from "react";
import { setNotify } from "./actions";

/** Admin's on/off switch for emails about join requests and queried legs. */
export default function NotifyCard({ on, email, ready }: { on: boolean; email: string; ready: boolean }) {
  const [value, setValue] = useState(on);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const flip = () => {
    const next = !value;
    setValue(next);
    start(async () => {
      const r = await setNotify(next);
      if (r && !r.ok) setValue(!next);
      setMsg(r);
    });
  };
  return (
    <section className="card space-y-3 p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="subtitle">Email me about requests</h2>
          <p className="muted mt-1">When someone asks to join, or queries a leg, we email you straight away with a link back here.</p>
        </div>
        <button type="button" role="switch" aria-checked={value} aria-label="Email me about requests" onClick={flip} disabled={busy}
          className={`relative mt-1 inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${value ? "bg-accent" : "bg-ink-soft/30"} disabled:opacity-60`}>
          <span className={`inline-block size-6 rounded-full bg-white shadow transition-transform ${value ? "translate-x-7" : "translate-x-1"}`} />
        </button>
      </div>
      <p className="text-sm text-ink-soft">{value ? <>Emails go to <span className="font-semibold text-ink">{email}</span> (your sign-in email).</> : "Off. You'll still see requests here on the Team page."}</p>
      {value && ready && <p className="text-[13px] text-ink-soft/80">Tip: if the first one lands in Junk, mark it &ldquo;Not junk&rdquo; so the rest come through.</p>}
      {!ready && <p className="note">Emails need RESEND_API_KEY and EMAIL_FROM in Vercel.</p>}
      {msg && !msg.ok && <p className="error">{msg.text}</p>}
    </section>
  );
}
