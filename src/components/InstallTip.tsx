"use client";
import { useEffect, useState } from "react";

/**
 * "Add TravelClaim to Home Screen" pop-up, shown once per visit after sign-in on phones.
 * - Android/Chrome: uses the browser's own install prompt (caught early by the script in app/layout.tsx).
 * - iPhone: Safari can't be prompted, so it shows the Share > Add to Home Screen steps.
 * - Never shown when already opened from the home screen, or once added.
 * - "Not now" hides it for a week, so it doesn't nag every sign-in.
 */

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Win = Window & { __tcInstall?: InstallEvent | null };

const KEY = "tc-install";
const SNOOZE_DAYS = 7;

function standalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

function blocked() {
  if (sessionStorage.getItem(KEY) === "shown") return true; // once per visit
  const v = localStorage.getItem(KEY);
  if (v === "installed") return true;
  return !!v && Date.now() < Number(v);
}

export default function InstallTip() {
  const [kind, setKind] = useState<"" | "ios" | "android">("");
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);

  useEffect(() => {
    if (standalone()) return;
    const w = window as Win;
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const android = /Android/.test(ua);

    const onPrompt = (e: Event) => { e.preventDefault(); w.__tcInstall = e as InstallEvent; setPrompt(e as InstallEvent); };
    const onInstalled = () => { localStorage.setItem(KEY, "installed"); setKind(""); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    let timer: ReturnType<typeof setTimeout> | undefined;
    if ((ios || android) && !blocked()) {
      // Short pause so the claims screen draws first and the pop-up doesn't feel like a wall.
      timer = setTimeout(() => {
        sessionStorage.setItem(KEY, "shown");
        if (w.__tcInstall) setPrompt(w.__tcInstall);
        setKind(ios ? "ios" : "android");
      }, 800);
    }
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!kind) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") later(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [kind]);

  function later() {
    localStorage.setItem(KEY, String(Date.now() + SNOOZE_DAYS * 864e5));
    setKind("");
  }

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    (window as Win).__tcInstall = null;
    setPrompt(null);
    if (outcome === "accepted") { localStorage.setItem(KEY, "installed"); setKind(""); }
    else later();
  }

  if (!kind) return null;
  const share = (
    <svg aria-hidden="true" width="15" height="18" viewBox="0 0 14 18" className="inline -mt-1 align-middle text-accent">
      <path d="M7 1v11M3.5 4.5 7 1l3.5 3.5M4.5 7.5H2v9.5h10V7.5H9.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  const plus = (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="inline -mt-0.5 align-middle text-accent">
      <rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 5v6M5 8h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
  const steps =
    kind === "ios"
      ? [<>Tap <b>Share</b> {share} in Safari (or <b>•••</b> then <b>Share</b>)</>, <>Tap <b>Add to Home Screen</b> {plus}</>, <>Tap <b>Add</b>, then open TravelClaim from the icon</>]
      : [<>Tap the <b>⋮</b> menu at the top right</>, <>Tap <b>Add to Home screen</b> (or <b>Install app</b>)</>, <>Tap <b>Install</b>, then open TravelClaim from the icon</>];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/35 p-3 backdrop-blur-[2px] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center" onClick={later}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-title"
        className="card w-full max-w-sm animate-[tc-rise_.28s_ease-out] bg-white p-6 pb-5"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/apple-touch-icon.png?v=2" alt="" width={52} height={52} className="rounded-[14px] shadow-[0_6px_16px_-8px_rgba(15,21,36,0.45)]" />
          <div>
            <h2 id="install-title" className="text-[22px] leading-tight">Add TravelClaim to your Home Screen</h2>
          </div>
        </div>
        <p className="muted mt-3 text-[15px]">Opens like an app, full screen, one tap from your home screen. You stay signed in.</p>

        {kind === "android" && prompt ? (
          <button type="button" className="btn btn-primary mt-5 w-full" onClick={install}>Add to Home Screen</button>
        ) : (
          <ol className="mt-4 space-y-2.5">
            {steps.map((s, i) => (
              <li key={i} className="flex items-start gap-3 text-[15px]">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[13px] font-bold text-accent">{i + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
        )}

        <button type="button" className={`btn mt-3 w-full ${kind === "android" && prompt ? "border-transparent bg-transparent text-ink-soft" : "btn-primary mt-5"}`} onClick={later}>
          {kind === "android" && prompt ? "Not now" : "Got it"}
        </button>
      </div>
    </div>
  );
}
