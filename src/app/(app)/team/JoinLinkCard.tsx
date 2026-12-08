"use client";
import { useState } from "react";

/** The company's shared join link: one link for everyone, approve each person after. */
export default function JoinLinkCard({ link, company, renew }: { link: string; company: string; renew: () => Promise<void> }) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const text = `Join ${company} on TravelClaim for your travel claims. Tap the link and make your login:`;

  async function copy() {
    try { await navigator.clipboard.writeText(`${text} ${link}`); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { window.prompt("Copy this link", link); }
  }
  async function share() {
    try { await navigator.share({ title: "TravelClaim", text, url: link }); }
    catch (e) { if ((e as Error)?.name !== "AbortError") await copy(); }
  }
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="subtitle">Join link</h2>
        <p className="muted mt-1">One link for everyone: text it, WhatsApp it, or post it in the group chat. People make their own login, then wait until you approve them here.</p>
      </div>
      <p className="truncate rounded-2xl border border-line bg-white px-4 py-3 font-mono text-[13px] text-ink-soft">{link}</p>
      <div className="flex gap-2">
        {canShare && <button type="button" onClick={share} className="btn btn-primary flex-1">Share link</button>}
        <button type="button" onClick={copy} className={`btn flex-1 ${canShare ? "" : "btn-primary"}`}>{copied ? "Copied" : "Copy link"}</button>
      </div>
      {confirming ? (
        <form action={async () => { await renew(); setConfirming(false); }} className="note flex flex-wrap items-center gap-2">
          <span className="flex-1">The old link stops working. People who already joined stay.</span>
          <button className="btn btn-sm btn-danger">Make new link</button>
          <button type="button" className="btn btn-sm" onClick={() => setConfirming(false)}>Keep</button>
        </form>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="text-sm font-medium text-ink-soft hover:text-accent">Link shared too widely? Make a new one</button>
      )}
    </section>
  );
}
