"use client";
import { useState, useTransition } from "react";
import { newLink, type LinkResult } from "./actions";
import ShareLink from "./ShareLink";

/** New link / Password link, and Cancel for unused invites. The link opens below the row. */
export default function PersonActions({ id, email, pending, cancel }: { id: string; email: string; pending: boolean; cancel: (fd: FormData) => Promise<void> }) {
  const [result, setResult] = useState<LinkResult>(null);
  const [busy, start] = useTransition();
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <div className="flex items-center gap-1.5">
        {confirming ? (
          <form action={cancel} className="flex items-center gap-1.5">
            <input type="hidden" name="id" value={id} />
            <button className="btn btn-sm btn-danger">Cancel invite</button>
            <button type="button" className="btn btn-sm" onClick={() => setConfirming(false)}>Keep</button>
          </form>
        ) : (
          <>
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => start(async () => setResult(await newLink(id)))}>
              {busy ? "Making…" : pending ? "New link" : "Password link"}
            </button>
            {pending && (
              <button type="button" className="btn btn-sm btn-icon btn-danger" aria-label={`Cancel invite for ${email}`} onClick={() => setConfirming(true)}>
                <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              </button>
            )}
          </>
        )}
      </div>
      {result && !result.ok && <p className="error w-full">{result.error}</p>}
      {result?.ok && <ShareLink email={result.email} link={result.link} fresh={result.fresh} onClose={() => setResult(null)} />}
    </>
  );
}
