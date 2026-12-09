"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import AgreeBox from "@/components/AgreeBox";
import LegalLinks from "@/components/LegalLinks";
import HowToVideo from "@/components/HowToVideo";
import { LEGAL_VERSION } from "@/lib/legal";

/** After an invite or password link: choose a password, then carry on into the app. */
export default function SetPassword() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);

  useEffect(() => {
    (async () => {
      const supabase = supabaseBrowser();
      setIsNew(new URLSearchParams(location.search).has("new"));
      // Supabase's own email links put the login in the address after "#".
      const hash = new URLSearchParams(location.hash.slice(1));
      const access_token = hash.get("access_token"), refresh_token = hash.get("refresh_token");
      if (access_token && refresh_token) {
        await supabase.auth.setSession({ access_token, refresh_token });
        if (hash.get("type") === "invite") setIsNew(true);
        history.replaceState(null, "", location.pathname + location.search);
      }
      const { data } = await supabase.auth.getUser();
      setEmail(data.user?.email ?? null);
      if (data.user?.invited_at && !data.user.user_metadata?.password_set) setIsNew(true);
      setReady(true);
    })();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== again) return setError("The two passwords don't match.");
    if (isNew && !agree) return setError("Tick the box to agree to the Terms of Use and Privacy Policy.");
    setBusy(true);
    const supabase = supabaseBrowser();
    const agreed = isNew ? { terms_accepted_at: new Date().toISOString(), terms_version: LEGAL_VERSION } : {};
    const { error } = await supabase.auth.updateUser({ password, data: { password_set: true, ...agreed } });
    // The database stamps the time itself. Ignored if supabase/fix-06-terms.sql hasn't been run yet.
    if (!error && isNew) {
      await supabase.rpc("accept_terms", { version: LEGAL_VERSION });
      await supabase.auth.refreshSession(); // so the login cookie carries the agreement straight away
    }
    setBusy(false);
    if (error) return setError(/same|different/i.test(error.message) ? "That's your old password. Pick a new one." : /weak|short|characters/i.test(error.message) ? "That password is too easy to guess. Try a longer one." : "Couldn't save your password. Try again.");
    router.replace(isNew ? "/profile" : "/");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <div className="mb-8">
        <span className="inline-flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-2xl bg-white shadow-[0_6px_16px_-8px_rgba(15,21,36,0.35)]">
            <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><path d="M7 22l6-12 5 7 7-10" stroke="#2d6cdf" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <span className="font-display text-[22px] font-bold tracking-[-0.025em]">Travel<span className="text-accent">Claim</span></span>
        </span>
        <h1 className="title mt-8">{isNew ? "Welcome aboard" : "Choose a new password"}</h1>
        <p className="muted mt-1.5">{isNew ? "Choose a password. You'll use it with your email to sign in from now on." : "Pick something you'll remember."}</p>
      </div>

      {ready && !email ? (
        <div className="card space-y-4 p-5 sm:p-6">
          <p className="text-[15px]">This link has expired or was already used. Ask the person who invited you for a new one.</p>
          <a href="/login" className="btn w-full">Go to sign in</a>
        </div>
      ) : (
        <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6">
          <div>
            <p className="label">Email</p>
            <p className="min-h-6 font-medium">{email ?? "…"}</p>
          </div>
          <div>
            <label className="label" htmlFor="pw">Password</label>
            <div className="relative">
              <input id="pw" className="input pr-16" type={show ? "text" : "password"} autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShow(s => !s)} className="absolute inset-y-0 right-2 px-2 text-sm font-semibold text-accent">{show ? "Hide" : "Show"}</button>
            </div>
            <p className="mt-1.5 text-xs text-ink-soft">At least 8 characters.</p>
          </div>
          <div>
            <label className="label" htmlFor="pw2">Type it again</label>
            <input id="pw2" className="input" type={show ? "text" : "password"} autoComplete="new-password" required value={again} onChange={e => setAgain(e.target.value)} />
          </div>
          {isNew && <AgreeBox checked={agree} onChange={setAgree} />}
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary mt-2 min-h-12 w-full text-base" disabled={busy || !ready}>{busy ? "Saving…" : isNew ? "Save and continue" : "Save password"}</button>
        </form>
      )}
      {isNew && email && <HowToVideo className="mt-6" />}
      <LegalLinks className="mt-8" />
    </main>
  );
}
