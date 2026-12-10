"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Profile } from "@/lib/data";

const BLUE = [20, 56, 199];

/** Turn a dark-on-white signature into blue ink on a clear background, cropped, with any ruled line removed. */
function processSignature(src: CanvasImageSource & { width: number; height: number }): Blob | Promise<Blob | null> | null {
  const sc = Math.min(1, 900 / src.width), W = Math.round(src.width * sc), H = Math.round(src.height * sc);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(src, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, ink = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) ink[i] = 255 - (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
  let cut = H;
  for (let y = 0; y < H; y++) { let n = 0; for (let x = 0; x < W; x++) if (ink[y * W + x] > 100) n++; if (n > W * 0.5) { cut = Math.max(0, y - 2); break; } }
  let x0 = W, x1 = -1, y0 = cut, y1 = -1;
  for (let y = 0; y < cut; y++) for (let x = 0; x < W; x++) if (ink[y * W + x] > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, o = document.createElement("canvas"); o.width = w; o.height = h;
  const og = o.getContext("2d")!, od = og.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = ink[(y + y0) * W + x + x0], j = (y * w + x) * 4;
    od.data[j] = BLUE[0]; od.data[j + 1] = BLUE[1]; od.data[j + 2] = BLUE[2];
    od.data[j + 3] = Math.max(0, Math.min(255, ((v - 30) * 255) / 195));
  }
  og.putImageData(od, 0, 0);
  return new Promise(ok => o.toBlob(ok, "image/png"));
}

export default function ProfileForm({ profile, signatureUrl, companyEmail, paperForm = true }: { profile: Profile; signatureUrl: string | null; companyEmail: string; paperForm?: boolean }) {
  const router = useRouter();
  const [f, setF] = useState({
    full_name: profile.full_name, form_name: profile.form_name, contractor_company: profile.contractor_company,
    sales_manager: profile.sales_manager, yard_address: profile.yard_address, yard_suburb: profile.yard_suburb,
  });
  // Only asked when the company hasn't set one address for everyone on Team (or they already chose their own).
  // Also false until supabase/fix-08-send-to.sql has been run.
  const hasSendTo = "send_to" in profile && (!companyEmail || !!profile.send_to);
  const [sendTo, setSendTo] = useState(profile.send_to ?? "");
  const [sig, setSig] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(signatureUrl);
  const [drawing, setDrawing] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pad = useRef<HTMLCanvasElement>(null);
  const drew = useRef(false);

  useEffect(() => {
    const c = pad.current; if (!drawing || !c) return;
    const r = c.getBoundingClientRect(); c.width = r.width * 2; c.height = r.height * 2;
    const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    drew.current = false;
    let down = false, last: [number, number] = [0, 0];
    const pt = (e: PointerEvent): [number, number] => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) * 2, (e.clientY - b.top) * 2]; };
    const dn = (e: PointerEvent) => { down = true; last = pt(e); c.setPointerCapture(e.pointerId); };
    const mv = (e: PointerEvent) => {
      if (!down) return; const p = pt(e);
      g.strokeStyle = "#000"; g.lineWidth = 5; g.lineCap = g.lineJoin = "round";
      g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p; drew.current = true;
    };
    const up = () => { down = false; };
    c.addEventListener("pointerdown", dn); c.addEventListener("pointermove", mv);
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    return () => { c.removeEventListener("pointerdown", dn); c.removeEventListener("pointermove", mv); c.removeEventListener("pointerup", up); c.removeEventListener("pointercancel", up); };
  }, [drawing]);

  async function applySig(b: Blob | null) {
    if (!b) return setMsg({ ok: false, text: "Couldn't find a signature in that image." });
    setSig(b); setPreview(URL.createObjectURL(b)); setDrawing(false);
  }
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    applySig(await processSignature(await createImageBitmap(file)));
  }
  async function keepDrawing() {
    if (!drew.current || !pad.current) return setMsg({ ok: false, text: "Draw your signature first." });
    applySig(await processSignature(pad.current));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const sb = supabaseBrowser();
    let signature_path = profile.signature_path;
    if (sig) {
      signature_path = `${profile.id}/signature.png`;
      const up = await sb.storage.from("signatures").upload(signature_path, sig, { upsert: true, contentType: "image/png" });
      if (up.error) { setBusy(false); return setMsg({ ok: false, text: "Couldn't save the signature: " + up.error.message }); }
    }
    const to = sendTo.trim().toLowerCase();
    if (to && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) { setBusy(false); return setMsg({ ok: false, text: "The send-to email doesn't look right. Check it, or leave it empty." }); }
    const { error } = await sb.from("profiles").update({
      ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])), signature_path, updated_at: new Date().toISOString(),
      ...(hasSendTo ? { send_to: to || null } : {}),
    }).eq("id", profile.id);
    setBusy(false);
    if (error) return setMsg({ ok: false, text: "Couldn't save: " + error.message });
    setMsg({ ok: true, text: "Saved." });
    router.refresh();
  }

  const field = (k: keyof typeof f, label: string, placeholder: string, hint?: string) => (
    <div>
      <label className="label" htmlFor={k}>{label}</label>
      <input id={k} className="input" required={k !== "sales_manager"} placeholder={placeholder} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />
      {hint && <p className="muted mt-1">{hint}</p>}
    </div>
  );

  return (
    <form onSubmit={save} className="card space-y-5 p-5 sm:p-6">
      <h2 className="eyebrow font-sans">Your details</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {field("full_name", "Full name", "Vincent O'Brien")}
        {field("form_name", paperForm ? "Name on the form" : "Short name", "Vinnie")}
        {field("contractor_company", "Your company", "KANDV87")}
        {paperForm && field("sales_manager", "Sales manager", "M. Turner")}
      </div>
      <h2 className="eyebrow font-sans border-t border-line/70 pt-5">Your yard</h2>
      {field("yard_address", "Yard address", "151 Bellarine Hwy, Newcomb VIC 3219")}
      {field("yard_suburb", "Yard suburb", "Newcomb", "Used to match your saved routes, and shown as Yard (Newcomb) on the form.")}

      {hasSendTo && (
        <div className="border-t border-line/70 pt-5">
          <h2 className="eyebrow font-sans mb-3">Sending claims</h2>
          <label className="label" htmlFor="send_to">Send claims to</label>
          <input id="send_to" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" className="input"
            placeholder={companyEmail || "accounts@company.com.au"} value={sendTo} onChange={e => setSendTo(e.target.value)} />
          <p className="muted mt-1">
            {companyEmail
              ? <>Leave empty to use your company&apos;s address ({companyEmail}). </>
              : <>The email your claims usually go to. </>}
            Tap Send on a claim and it&apos;s emailed there, with a copy to you.
          </p>
        </div>
      )}

      <div className="border-t border-line/70 pt-5">
        <h2 className="eyebrow font-sans mb-3">Signature</h2>
        {drawing ? (
          <div className="space-y-2">
            <canvas ref={pad} className="h-36 w-full touch-none rounded-2xl border border-dashed border-ink-soft/40 bg-white" />
            <div className="flex gap-2">
              <button type="button" className="btn" onClick={keepDrawing}>Use this</button>
              <button type="button" className="btn" onClick={() => setDrawing(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex h-24 items-center justify-center rounded-2xl border border-line bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {preview ? <img src={preview} alt="Your signature" className="max-h-16" /> : <span className="muted">No signature yet</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn" onClick={() => setDrawing(true)}>Draw</button>
              <label className="btn cursor-pointer">Upload photo<input type="file" accept="image/*" className="sr-only" onChange={upload} /></label>
            </div>
          </div>
        )}
        <p className="mt-2 text-xs text-ink-soft">Your signature is only used to sign your own claim forms. <a href="/privacy" className="font-semibold text-accent">Privacy</a></p>
      </div>

      {msg && <p className={msg.ok ? "note" : "error"}>{msg.text}</p>}
      <button className="btn btn-primary min-h-12 w-full text-base" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
    </form>
  );
}
