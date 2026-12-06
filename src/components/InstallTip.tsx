"use client";
import { useEffect, useState } from "react";

/** One-time tip on phones: add TravelClaim to the home screen so it opens like an app. Hidden once installed or dismissed. */
export default function InstallTip() {
  const [kind, setKind] = useState<"" | "ios" | "android">("");
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    if (standalone || localStorage.getItem("tc-install-tip") === "no") return;
    const ua = navigator.userAgent;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKind(/iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : "");
  }, []);
  if (!kind) return null;
  const close = () => { localStorage.setItem("tc-install-tip", "no"); setKind(""); };
  return (
    <div className="card mb-5 flex items-start gap-3 p-4">
      <img src="/icons/apple-touch-icon.png?v=2" alt="" width={44} height={44} className="rounded-xl" />
      <div className="min-w-0 flex-1 text-[15px]">
        <p className="font-semibold">Put TravelClaim on your home screen</p>
        {kind === "ios" ? (
          <p className="muted">In Safari, tap <b>Share</b>{" "}<svg aria-hidden="true" width="14" height="16" viewBox="0 0 14 18" className="inline -mt-1 align-middle"><path d="M7 1v11M3.5 4.5 7 1l3.5 3.5M4.5 7.5H2v9.5h10V7.5H9.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>{" "}then <b>Add to Home Screen</b>. Open it from the icon and sign in once.</p>
        ) : (
          <p className="muted">In Chrome, tap <b>⋮</b> then <b>Add to Home screen</b>. Open it from the icon and sign in once.</p>
        )}
      </div>
      <button type="button" onClick={close} aria-label="Hide tip" className="muted -mr-1 -mt-1 rounded-full px-2 text-xl leading-none">×</button>
    </div>
  );
}
