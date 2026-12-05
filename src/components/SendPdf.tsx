"use client";
import { useRef, useState } from "react";

type State = "idle" | "busy" | "tap";

/**
 * Gets the PDF, then opens the phone's share sheet (pick Mail to email it). Falls back to a download on computers.
 * iPhones only allow the share sheet straight after a tap. If loading the PDF took too long, the button turns into
 * "Tap to send" and the second tap opens the share sheet at once with the PDF already loaded.
 */
export default function SendPdf({ url, fileName, label = "Send", primary = false }: { url: string; fileName: string; label?: string; primary?: boolean }) {
  const [state, setState] = useState<State>("idle");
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

  return (
    <button type="button" onClick={go} disabled={state === "busy"} className={`btn ${primary || state === "tap" ? "btn-primary" : ""} min-h-10 px-4`}>
      {state === "busy" ? "Preparing…" : state === "tap" ? "Tap to send" : label}
    </button>
  );
}
