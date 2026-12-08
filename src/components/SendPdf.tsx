"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

type State = "idle" | "busy" | "tap" | "ask" | "emailing" | "sent";

/**
 * Gets the PDF, then opens the phone's share sheet (pick Mail to email it). Falls back to a download on computers.
 * iPhones only allow the share sheet straight after a tap. If loading the PDF took too long, the button turns into
 * "Tap to send" and the second tap opens the share sheet at once with the PDF already loaded.
 *
 * With `emailTo` (the person's usual "send claims to" address, when emailing is switched on), the first tap
 * asks "Email to accounts@...?" in place. Send emails it straight from the server, with the PDF attached and a
 * copy to the subbie. "Other" opens the share sheet as before, for the odd one-off.
 *
 * `sentOn` (e.g. "4 Dec") keeps a sent claim's button green, "Sent 4 Dec", so nobody sends it twice by mistake;
 * tapping it asks before sending again. `changed` = edited since it was sent: the button becomes "Send correction".
 */
export default function SendPdf({ url, fileName, label = "Send", primary = false, emailTo, ids, wide = false, sentOn, changed = false }: {
  url: string; fileName: string; label?: string; primary?: boolean;
  emailTo?: string | null; ids?: string[]; wide?: boolean; sentOn?: string | null; changed?: boolean;
}) {
  const [state, setState] = useState<State>("idle");
  const router = useRouter();
  const file = useRef<File | null>(null);
  const link = useRef<string>("");
  const title = fileName.replace(/_/g, " ").replace(".pdf", "");

  function download(f: File) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f); a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }

  // Called with no await before it, so the tap still counts on iPhone.
  function share(f: File) {
    if (!navigator.canShare?.({ files: [f] })) { download(f); setState("idle"); return; }
    navigator.share({ files: [f], title }).then(
      () => setState("idle"),
      (e: DOMException) => {
        if (e?.name === "AbortError") setState("idle");            // they closed the share sheet
        else if (e?.name === "NotAllowedError") setState("tap");   // tap expired while loading: next tap sends
        else { setState("idle"); window.location.href = link.current || url; } // anything else: just open the PDF
      },
    );
  }

  async function go() {
    if (file.current) { share(file.current); return; }
    setState("busy");
    try {
      // Ask for a short-lived direct link first (big PDFs can't come back through the server).
      const res = await fetch(url + (url.includes("?") ? "&" : "?") + "link=1");
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.url) throw new Error(out.error || "Couldn't make the PDF.");
      link.current = out.url;
      const pdf = await fetch(out.url);
      if (!pdf.ok) throw new Error("Couldn't download the PDF.");
      file.current = new File([await pdf.blob()], fileName, { type: "application/pdf" });
      share(file.current);
    } catch (e) {
      setState("idle");
      // If the link worked but the download didn't, open the PDF itself; Safari's share button can still email it.
      if (link.current) { window.location.href = link.current; return; }
      const m = (e as Error).message;
      alert(m === "Load failed" || m === "Failed to fetch" ? "Couldn't reach TravelClaim. Check your signal and try again." : m);
    }
  }

  async function email() {
    setState("emailing");
    try {
      const res = await fetch("/api/claims/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "Couldn't send the email.");
      setState("sent");
      router.refresh();
      setTimeout(() => setState(s => (s === "sent" ? "idle" : s)), 4000);
    } catch (e) {
      setState("ask");
      const m = (e as Error).message;
      alert(m === "Load failed" || m === "Failed to fetch" ? "Couldn't reach TravelClaim. Check your signal and try again." : m);
    }
  }

  if (emailTo && ids?.length && (state === "ask" || state === "emailing")) return (
    <div role="alertdialog" aria-label={`Email to ${emailTo}?`} className={`flex basis-full flex-wrap items-center justify-end gap-2 ${wide ? "col-span-2" : ""}`}>
      <span className="mr-auto min-w-0 text-sm text-ink-soft">
        {changed && sentOn ? <>Send the corrected claim to <b className="break-all font-semibold text-ink">{emailTo}</b>? It replaces the one sent {sentOn}.</>
          : sentOn ? <>Already sent {sentOn}. Send it again to <b className="break-all font-semibold text-ink">{emailTo}</b>?</>
          : <>Email to <b className="break-all font-semibold text-ink">{emailTo}</b>?</>}
      </span>
      <button type="button" onClick={() => setState("idle")} disabled={state === "emailing"} className="btn btn-sm">Cancel</button>
      {!sentOn && <button type="button" onClick={() => { setState("idle"); go(); }} disabled={state === "emailing"} className="btn btn-sm">Other</button>}
      <button type="button" onClick={email} disabled={state === "emailing"} className="btn btn-sm btn-primary">
        {state === "emailing" ? "Sending…" : changed && sentOn ? "Send correction" : sentOn ? "Send again" : "Send"}
      </button>
    </div>
  );
  const tick = <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  const green = `btn border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-100 ${wide ? "col-span-2 min-h-12 text-base" : "btn-sm"}`;
  if (state === "sent") return <span role="status" className={`${green} pointer-events-none`}>{tick} Sent</span>;

  const tap = () => (emailTo && ids?.length && state === "idle" ? setState("ask") : go());
  // Already sent (and not changed since): stays green so they know it's gone. Tapping asks before sending again.
  if (emailTo && sentOn && !changed && state === "idle") return (
    <button type="button" onClick={tap} className={green} aria-label={`Sent ${sentOn}. Tap to send again.`}>{tick} Sent {sentOn}</button>
  );
  if (emailTo && sentOn && changed && state === "idle") label = "Send correction";
  return (
    <button type="button" onClick={tap} disabled={state === "busy"} className={`btn ${wide ? "col-span-2 min-h-12 text-base" : "btn-sm"} ${primary || state === "tap" ? "btn-primary" : ""}`}>
      {state === "busy" ? "Preparing…" : state === "tap" ? "Tap to send" : label}
    </button>
  );
}
