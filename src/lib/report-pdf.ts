// The TravelClaim travel report: a clean, typed claim PDF for any company that doesn't have its own paper form.
// Only lays out numbers the engine already worked out (CLAUDE.md rule 2): nothing is added up here.
import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type PDFImage, type RGB } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { ClaimResult, Rules, Stop } from "./engine";

export interface ReportPeople {
  fullName: string;      // the subbie, e.g. Vincent O'Brien
  business: string;      // their business, e.g. KANDV87
  yardAddress: string;   // where the day starts and ends
  companyName: string;   // the company being claimed from
}

const W = 595.28, H = 841.89, M = 44;           // A4, margin
const INK = rgb(0.059, 0.082, 0.141);           // #0f1524
const SOFT = rgb(0.294, 0.345, 0.455);          // #4b5874
const FAINT = rgb(0.56, 0.6, 0.68);
const LINE = rgb(0.875, 0.894, 0.933);          // #dfe4ee
const ACCENT = rgb(0.176, 0.424, 0.875);        // #2d6cdf
const ACCENT_SOFT = rgb(0.933, 0.949, 0.992);   // #eef2fd
const ZEBRA = rgb(0.973, 0.976, 0.984);

const DIR = path.join(process.cwd(), "assets", "report");
let fontCache: Record<string, Uint8Array> | null = null;
async function fontFiles() {
  if (!fontCache) {
    const names = ["Archivo-ExtraBold", "Geist-Regular", "Geist-Medium", "Geist-SemiBold"];
    const files = await Promise.all(names.map(n => fs.readFile(path.join(DIR, n + ".ttf"))));
    fontCache = Object.fromEntries(names.map((n, i) => [n, files[i]]));
  }
  return fontCache;
}

/** "2026-12-04" -> "Friday 4 December 2026" */
export function longDate(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  return d.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(",", "");
}
const auDate = (iso: string) => iso.split("-").reverse().join("/");
const money = (cents: number) => "$" + (cents / 100).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rateText = (cents: number) => (cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`) + " a minute";

/** What was done at a stop, e.g. "Install, dismantle · HOP, FEPS". */
function work(s: Stop) {
  const dirs = [...new Set(s.jobs.map(j => j.direction))].map((d, i) => (i ? d : d[0].toUpperCase() + d.slice(1)));
  const products = [...new Set(s.jobs.map(j => j.product.trim().toUpperCase()).filter(Boolean))];
  return [dirs.join(", "), products.join(", ")].filter(Boolean).join(" · ");
}
const jobNos = (s: Stop) => [...new Set(s.jobs.map(j => j.jobNo.replace(/^#/, "").trim().toUpperCase()).filter(Boolean))];
const placeName = (p: string, yard: boolean) => (yard ? `Yard (${p})` : p);

export async function buildReportPdf(opts: {
  date: string; claim: ClaimResult; rules: Rules; people: ReportPeople; signaturePng?: Uint8Array | null;
}): Promise<Uint8Array> {
  const { claim, rules, people, date } = opts;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const f = await fontFiles();
  const [display, reg, med, semi] = await Promise.all([
    doc.embedFont(f["Archivo-ExtraBold"], { subset: true }), doc.embedFont(f["Geist-Regular"], { subset: true }),
    doc.embedFont(f["Geist-Medium"], { subset: true }), doc.embedFont(f["Geist-SemiBold"], { subset: true }),
  ]);
  const sig: PDFImage | null = opts.signaturePng ? await doc.embedPng(opts.signaturePng) : null;
  doc.setTitle(`Travel claim ${auDate(date)}${people.fullName ? " - " + people.fullName : ""}`);
  doc.setAuthor(people.fullName || "TravelClaim");
  doc.setCreator("TravelClaim (travelclaimapp.com)");

  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M; // cursor, measured from the bottom like pdf-lib

  type T = { x: number; y: number; size?: number; font?: PDFFont; color?: RGB; maxW?: number; align?: "left" | "right" };
  const text = (s: string, o: T) => {
    let size = o.size ?? 9.5; const font = o.font ?? reg;
    if (o.maxW) while (font.widthOfTextAtSize(s, size) > o.maxW && size > 6.5) size -= 0.25;
    if (o.maxW && font.widthOfTextAtSize(s, size) > o.maxW) { while (s.length > 1 && font.widthOfTextAtSize(s + "…", size) > o.maxW) s = s.slice(0, -1); s += "…"; }
    const x = o.align === "right" ? o.x - font.widthOfTextAtSize(s, size) : o.x;
    page.drawText(s, { x, y: o.y, size, font, color: o.color ?? INK });
  };
  const wrap = (s: string, font: PDFFont, size: number, maxW: number, maxLines = 2) => {
    const words = s.split(/\s+/), lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? cur + " " + w : w;
      if (font.widthOfTextAtSize(t, size) <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] += " …"; }
    return lines;
  };
  const rule = (yy: number, x1 = M, x2 = W - M, c = LINE, t = 0.75) => page.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: t, color: c });
  const eyebrow = (s: string, x: number, yy: number) => text(s.toUpperCase(), { x, y: yy, size: 7.5, font: semi, color: SOFT });

  // ------------------------------------------------------------------ header
  const header = (first: boolean) => {
    // wordmark: a small route line (dot, curve, dot) + TravelClaim
    const top = H - M;
    page.drawCircle({ x: M + 3, y: top - 13, size: 3, color: ACCENT });
    page.drawSvgPath("M 0 0 C 6 -10, 12 10, 18 0", { x: M + 3, y: top - 13, borderColor: ACCENT, borderWidth: 1.6 });
    page.drawCircle({ x: M + 21, y: top - 13, size: 3, borderColor: ACCENT, borderWidth: 1.4, color: rgb(1, 1, 1) });
    text("TravelClaim", { x: M + 30, y: top - 17.5, size: 13, font: display });
    text(first ? "TRAVEL CLAIM" : "TRAVEL CLAIM (CONTINUED)", { x: W - M, y: top - 10, size: 7.5, font: semi, color: ACCENT, align: "right" });
    text(longDate(date), { x: W - M, y: top - 24, size: 10, font: semi, align: "right" });
    rule(top - 36, M, W - M, INK, 1.1);
    y = top - 36;
  };
  header(true);

  // ------------------------------------------------------------------ who / what
  y -= 22;
  const colW = (W - 2 * M - 24) / 3, cx = [M, M + colW + 12, M + 2 * (colW + 12)];
  eyebrow("Claim from", cx[0], y); eyebrow("Claim to", cx[1], y); eyebrow("Yard (start and finish)", cx[2], y);
  y -= 15;
  text(people.fullName || "-", { x: cx[0], y, size: 11, font: semi, maxW: colW });
  text(people.companyName || "-", { x: cx[1], y, size: 11, font: semi, maxW: colW });
  const yardLines = wrap(people.yardAddress || "-", med, 9.5, colW, 2);
  yardLines.forEach((l, i) => text(l, { x: cx[2], y: y - i * 12, size: 9.5, font: med }));
  y -= 13;
  text(people.business || "", { x: cx[0], y, size: 9, color: SOFT, maxW: colW });
  text(`Work date ${auDate(date)}  ·  ${claim.stops.length} ${claim.stops.length === 1 ? "site" : "sites"}, ${claim.legs.length} legs`, { x: cx[1], y, size: 9, color: SOFT, maxW: colW });

  // ------------------------------------------------------------------ amount card
  y -= 22;
  const cardH = 62;
  page.drawRectangle({ x: M, y: y - cardH, width: W - 2 * M, height: cardH, color: ACCENT_SOFT, borderColor: rgb(0.82, 0.86, 0.96), borderWidth: 0.75 });
  page.drawRectangle({ x: M, y: y - cardH, width: 3.5, height: cardH, color: ACCENT });
  eyebrow("Amount requested (ex GST)", M + 18, y - 20);
  text(money(claim.amountCents), { x: M + 18, y: y - 47, size: 25, font: display, color: INK });
  const stat = (label: string, value: string, x: number) => {
    eyebrow(label, x, y - 20);
    text(value, { x, y: y - 42, size: 15, font: display });
  };
  stat("Paid minutes", String(claim.paidMins), W - M - 250);
  stat("Paid legs", `${claim.paidLegs} of ${claim.legs.length}`, W - M - 150);
  stat("Rate", rateText(rules.centsPerMin).replace(" a minute", "/min"), W - M - 62);
  y -= cardH;

  // ------------------------------------------------------------------ table helper (with page breaks)
  type Col = { label: string; w: number; align?: "right"; font?: PDFFont };
  const footerSpace = M + 22;
  const newPage = () => { page = doc.addPage([W, H]); header(false); y -= 18; };
  function table(title: string, cols: Col[], rows: { cells: string[]; muted?: boolean; lines?: number }[], foot?: string[]) {
    const head = () => {
      y -= 8;
      let x = M;
      page.drawRectangle({ x: M, y: y - 16, width: W - 2 * M, height: 16, color: ZEBRA });
      cols.forEach(c => { eyebrow(c.label, c.align === "right" ? x + c.w - 8 - semi.widthOfTextAtSize(c.label.toUpperCase(), 7.5) : x + 8, y - 11); x += c.w; });
      y -= 16;
    };
    if (y - 60 < footerSpace) newPage();
    y -= 22;
    text(title, { x: M, y, size: 12.5, font: display });
    head();
    for (const r of rows) {
      const wrapped = r.cells.map((s, i) => (cols[i].align ? [s] : wrap(s, cols[i].font ?? reg, 9, cols[i].w - 14, r.lines ?? 2)));
      const lines = Math.max(...wrapped.map(w => w.length));
      const rowH = 9 + lines * 11;
      if (y - rowH < footerSpace) { newPage(); y -= 4; text(title + " (continued)", { x: M, y: y - 4, size: 10, font: semi, color: SOFT }); y -= 6; head(); }
      let x = M;
      wrapped.forEach((ls, i) => {
        const c = cols[i];
        ls.forEach((l, k) => text(l, {
          x: c.align ? x + c.w - 8 : x + 8, y: y - 13.5 - k * 11, size: 9, align: c.align,
          font: c.font ?? reg, color: r.muted ? FAINT : INK,
        }));
        x += c.w;
      });
      y -= rowH;
      rule(y);
    }
    if (foot) {
      if (y - 24 < footerSpace) { newPage(); head(); }
      let x = M;
      rule(y, M, W - M, INK, 0.9);
      foot.forEach((s, i) => { const c = cols[i]; if (s) text(s, { x: c.align ? x + c.w - 8 : x + 8, y: y - 15, size: 9.5, font: semi, align: c.align }); x += c.w; });
      y -= 22;
    }
  }

  // ------------------------------------------------------------------ jobs
  const full = W - 2 * M;
  table("Jobs", [
    { label: "#", w: 24 }, { label: "Job number", w: 106, font: med }, { label: "Customer", w: 108 },
    { label: "Site address", w: full - 24 - 106 - 108 - 112 }, { label: "Work", w: 112 },
  ], claim.stops.map((s, i) => ({ cells: [String(i + 1), jobNos(s).join(", "), [...new Set(s.jobs.map(j => j.builder))].join(", "), s.address, work(s)], lines: 3 })));

  // ------------------------------------------------------------------ legs
  const legRows = claim.legs.map((l, i) => {
    const first = i === 0, last = i === claim.legs.length - 1;
    return {
      cells: [String(i + 1), placeName(l.from, first), placeName(l.to, last), `${l.km ?? "-"}`, `${l.mins ?? "-"}`, l.plus ? `+${l.plus}` : "0"],
      muted: !l.plus,
    };
  });
  table("Travel", [
    { label: "Leg", w: 34 }, { label: "From", w: 150 }, { label: "To", w: 150 },
    { label: "km", w: 56, align: "right" }, { label: "Mins", w: 56, align: "right" }, { label: "Paid mins", w: full - 34 - 300 - 112, align: "right", font: semi },
  ], legRows, ["", "Total", "", String(claim.allKm), String(claim.allMins), `+${claim.paidMins}`]);

  // ------------------------------------------------------------------ how it adds up
  if (y - 120 < footerSpace) newPage();
  y -= 20;
  text("How it adds up", { x: M, y, size: 12.5, font: display });
  y -= 10;
  const boxTop = y;
  const what = claim.paidLegs === 1 ? "leg" : "legs";
  const sumLines: [string, string][] = claim.paidLegs
    ? [
        [`Minutes on the ${claim.paidLegs} ${what} over ${rules.freeMinsPerLeg} min`, `${claim.totalMins} mins`],
        [`Less free time (${claim.paidLegs} ${what} x ${rules.freeMinsPerLeg} min)`, `- ${claim.freeMins} mins`],
        ["Paid minutes", `${claim.paidMins} mins`],
        [`At ${rateText(rules.centsPerMin)}`, money(claim.amountCents)],
      ]
    : [["No leg went over the free time, so nothing is claimed for this day.", money(0)]];
  sumLines.forEach(([a, b], i) => {
    const yy = boxTop - 15 - i * 15.5, lastLine = i === sumLines.length - 1;
    if (lastLine && sumLines.length > 1) rule(yy + 11.5, M + 12, W - M - 12, LINE);
    text(a, { x: M + 12, y: yy, size: 9.5, font: lastLine ? semi : reg, color: lastLine ? INK : SOFT });
    text(b, { x: W - M - 12, y: yy, size: 9.5, font: lastLine ? semi : med, align: "right" });
  });
  y = boxTop - 15 - (sumLines.length - 1) * 15.5 - 9;
  page.drawRectangle({ x: M, y, width: W - 2 * M, height: boxTop - y, borderColor: LINE, borderWidth: 0.75 });
  y -= 14;
  const notes = [`Each leg's first ${rules.freeMinsPerLeg} minutes are unpaid. A leg of ${rules.freeMinsPerLeg} minutes or less earns nothing and never takes away from the total.`];
  if (claim.skipped.length) {
    const n = claim.skipped.length;
    notes.push(`${n} ${n === 1 ? "job was" : "jobs were"} left off (rectification, not billed for travel): ${claim.skipped.map(j => j.jobNo.toUpperCase()).join(", ")}.`);
  }
  notes.forEach(n => wrap(n, reg, 8, W - 2 * M, 3).forEach(l => { text(l, { x: M, y, size: 8, color: SOFT }); y -= 10.5; }));

  // ------------------------------------------------------------------ declaration + signature
  if (y - 98 < footerSpace) newPage();
  y -= 18;
  text("Declaration", { x: M, y, size: 12.5, font: display });
  y -= 15;
  wrap("I declare that I drove the travel above for these jobs on this day, in the order shown.", reg, 9.5, W - 2 * M).forEach(l => { text(l, { x: M, y, size: 9.5, color: SOFT }); y -= 12; });
  y -= 40;
  const sx = M, sw = 220, nx = M + sw + 30, nw = 150, dx = nx + nw + 30, dw = W - M - dx;
  if (sig) {
    let h = 42, w = (h * sig.width) / sig.height;
    if (w > sw - 10) { w = sw - 10; h = (w * sig.height) / sig.width; }
    page.drawImage(sig, { x: sx + 4, y: y + 1, width: w, height: h });
  }
  text(people.fullName || "", { x: nx, y: y + 6, size: 10.5, font: med, maxW: nw });
  text(auDate(date), { x: dx, y: y + 6, size: 10.5, font: med, maxW: dw });
  rule(y, sx, sx + sw, INK, 0.75); rule(y, nx, nx + nw, INK, 0.75); rule(y, dx, W - M, INK, 0.75);
  eyebrow("Signature", sx, y - 12); eyebrow("Name", nx, y - 12); eyebrow("Date", dx, y - 12);

  // ------------------------------------------------------------------ footer on every page
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M + 12 }, end: { x: W - M, y: M + 12 }, thickness: 0.75, color: LINE });
    p.drawText("Made with TravelClaim  ·  travelclaimapp.com  ·  Leg times from the company's saved routes and road traffic data", { x: M, y: M, size: 7, font: reg, color: FAINT });
    const pn = `Page ${i + 1} of ${pages.length}`;
    p.drawText(pn, { x: W - M - reg.widthOfTextAtSize(pn, 7), y: M, size: 7, font: reg, color: FAINT });
  });

  return doc.save();
}
