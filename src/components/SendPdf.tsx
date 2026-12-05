"use client";
import { useState } from "react";

/** Gets the PDF, then opens the phone's share sheet (pick Mail to email it). Falls back to a download on computers. */
export default function SendPdf({ url, fileName, label = "Send", primary = false }: { url: string; fileName: string; label?: string; primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn't make the PDF.");
      const file = new File([await res.blob()], fileName, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: fileName.replace(/_/g, " ").replace(".pdf", "") }).catch(() => {});
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file); a.download = fileName; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      }
    } catch (e) { alert((e as Error).message); }
    setBusy(false);
  }
  return (
    <button type="button" onClick={go} disabled={busy} className={`btn ${primary ? "btn-primary" : ""} min-h-10 px-4`}>
      {busy ? "Preparing…" : label}
    </button>
  );
}
