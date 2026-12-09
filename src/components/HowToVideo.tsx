"use client";
import { useState } from "react";

/** Tap-to-open card with the 1 minute subbie how-to video. Stays small until tapped. */
export default function HowToVideo({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  if (open)
    return (
      <div className={`card overflow-hidden p-2 ${className}`}>
        <video src="/how-to/how-to.mp4" poster="/how-to/poster.jpg" controls autoPlay playsInline preload="metadata"
          className="block aspect-[9/16] max-h-[78dvh] w-full rounded-[18px] bg-[#0f1524] object-contain" />
        <button type="button" onClick={() => setOpen(false)} className="mt-2 w-full py-1.5 text-sm font-semibold text-accent">Close video</button>
      </div>
    );
  return (
    <button type="button" onClick={() => setOpen(true)} className={`card flex w-full items-center gap-4 p-3 text-left transition hover:-translate-y-0.5 ${className}`}>
      <span className="relative block h-[84px] w-[48px] shrink-0 overflow-hidden rounded-xl bg-[#0f1524] shadow-[0_6px_16px_-8px_rgba(15,21,36,0.5)]">
        <img src="/how-to/poster.jpg" alt="" className="size-full object-cover" />
        <span className="absolute inset-0 grid place-items-center bg-black/20">
          <span className="grid size-7 place-items-center rounded-full bg-white/95">
            <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.5v9l7.5-4.5z" fill="#2d6cdf" /></svg>
          </span>
        </span>
      </span>
      <span>
        <span className="block font-semibold text-ink">Watch the 1 min how-to</span>
        <span className="muted mt-0.5 block text-sm">See how a claim is done, from run sheet to sent.</span>
      </span>
    </button>
  );
}
