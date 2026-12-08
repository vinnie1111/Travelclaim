"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import Brand from "@/components/Brand";
import AgreeBox from "@/components/AgreeBox";
import LegalLinks from "@/components/LegalLinks";
import { LEGAL_VERSION } from "@/lib/legal";

/** Logins made before the Terms existed: agree once, then carry on. */
export default function AcceptTerms() {
  const router = useRouter();
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!agree) return setError("Tick the box to agree to the Terms of Use and Privacy Policy.");
    setBusy(true); setError("");
    const supabase = supabaseBrowser();
    const { error } = await supabase.auth.updateUser({ data: { terms_accepted_at: new Date().toISOString(), terms_version: LEGAL_VERSION } });
    if (error) { setBusy(false); return setError("Couldn't save that. Try again."); }
    await supabase.rpc("accept_terms", { version: LEGAL_VERSION }); // ignored if fix-06 hasn't been run
    await supabase.auth.refreshSession(); // so the login cookie carries the agreement straight away
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <div className="mb-8">
        <Brand />
        <h1 className="title mt-8">A quick one before you carry on</h1>
        <p className="muted mt-1.5">We&apos;ve added a Privacy Policy and Terms of Use. They explain what TravelClaim keeps, why, and how to have it deleted. Please read them and tick the box.</p>
      </div>
      <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6">
        <AgreeBox checked={agree} onChange={setAgree} />
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary min-h-12 w-full text-base" disabled={busy}>{busy ? "Saving…" : "Agree and continue"}</button>
      </form>
      <LegalLinks className="mt-8" />
    </main>
  );
}
