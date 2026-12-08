"use client";
import LegalLinks from "@/components/LegalLinks";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function LoginForm({ linkProblem }: { linkProblem: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // linkProblem: came from an invite or password link that didn't work.
  const [error, setError] = useState(linkProblem ? "That link has expired or was already used. Ask the person who invited you to send a new one." : "");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError("That email and password didn't match.");
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <div className="mb-8">
        <a href="/welcome" className="inline-flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-2xl bg-white shadow-[0_6px_16px_-8px_rgba(15,21,36,0.35)]">
            <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><path d="M7 22l6-12 5 7 7-10" stroke="#2d6cdf" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <span className="font-display text-[22px] font-bold tracking-[-0.025em]">Travel<span className="text-accent">Claim</span></span>
        </a>
        <h1 className="title mt-8">Sign in</h1>
        <p className="muted mt-1.5">Your travel claim, straight from your run sheet.</p>
      </div>
      <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6">
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="pw">Password</label>
          <input id="pw" className="input" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary mt-2 min-h-12 w-full text-base" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="muted mt-6 text-center">New here? <a href="/how-to" className="font-semibold text-accent">Watch the 1 min how-to video</a></p>
      <LegalLinks className="mt-6" />
    </main>
  );
}
