"use client";
import { useRef, useState } from "react";
import { switchDemoUser, leaveDemo } from "@/lib/demo/actions";

export interface DemoPersonOption { id: string; label: string }

/** Strip at the top of every screen in the "Try the demo" sandbox: who you're viewing as, and a way out. */
export default function DemoBar({ people, me }: { people: DemoPersonOption[]; me: string }) {
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mx-auto mb-2 flex max-w-2xl items-center gap-2 rounded-full border border-amber-200/80 bg-amber-50/95 py-1 pr-1 pl-3 text-[13px] shadow-[0_4px_14px_-8px_rgba(15,21,36,0.3)]">
      <span className="shrink-0 rounded-full bg-amber-500 px-2 py-0.5 text-[10.5px] font-bold tracking-[0.08em] text-white">DEMO</span>
      <form ref={form} action={switchDemoUser} onSubmit={() => setBusy(true)} className="flex min-w-0 flex-1 items-center gap-1.5">
        <label htmlFor="demo-as" className="hidden shrink-0 font-medium text-ink-soft sm:inline">Viewing as</label>
        <select id="demo-as" name="id" defaultValue={me} disabled={busy} aria-label="Viewing as"
          onChange={() => { setBusy(true); form.current?.requestSubmit(); }}
          className="min-h-8 min-w-0 flex-1 truncate rounded-full border border-amber-200 bg-white px-2.5 py-1 text-[13px] font-semibold text-ink sm:flex-none">
          {people.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        {busy && <span className="shrink-0 text-ink-soft" role="status">Switching…</span>}
      </form>
      <form action={leaveDemo}>
        <button className="min-h-8 shrink-0 rounded-full px-2.5 font-semibold text-ink-soft hover:text-ink">Leave demo</button>
      </form>
    </div>
  );
}
