"use client";
import { useState } from "react";

/** A one-time sign-up link with Share (text, WhatsApp, email…) and Copy buttons. */
export default function ShareLink({ email, link, fresh, onClose }: { email: string; link: string; fresh: boolean; onClose?: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = fresh
    ? "You're invited to TravelClaim, for your travel claims. Tap the link to choose your password:"
    : "Here's your TravelClaim link. Tap it to choose a new password:";

  async function share() {
    try { await navigator.share({ title: "TravelClaim", text, url: link }); }
    catch (e) { if ((e as Error)?.name !== "AbortError") await copy(); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(`${text} ${link}`); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { window.prompt("Copy this link", link); }
  }
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <div className="note w-full space-y-3" role="status">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent text-white" aria-hidden="true">
          <svg width="13" height="13" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{fresh ? "Invite ready" : "New link ready"} for {email}</p>
          <p className="text-ink-soft">Send it by text, WhatsApp or email. It works once.</p>
        </div>
        {onClose && <button type="button" onClick={onClose} className="-m-1 p-1 text-ink-soft hover:text-ink" aria-label="Close">✕</button>}
      </div>
      <p className="truncate rounded-xl border border-line bg-white px-3 py-2 font-mono text-[12.5px] text-ink-soft">{link}</p>
      <div className="flex gap-2">
        {canShare && <button type="button" onClick={share} className="btn btn-primary btn-sm flex-1">Share link</button>}
        <button type="button" onClick={copy} className={`btn btn-sm ${canShare ? "" : "btn-primary"} flex-1`}>{copied ? "Copied" : "Copy link"}</button>
      </div>
    </div>
  );
}
