// Makes the claim PDF. Each company picks its look in rules.claimForm:
//  - "report" (default): the TravelClaim travel report (src/lib/report-pdf.ts)
//  - "apr-form": the company's paper "Additional Payment Request Form" (assets/form.pdf), filled below:
//    blue handwriting text, ticks and the signature drawn over the blank form.
// Same positions as the original fill_travel_claim.py (measured from the TOP of the page).
import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, LineCapStyle, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { ClaimResult, Rules } from "./engine";
import { buildReportPdf } from "./report-pdf";

export interface FormProfile {
  formName: string;      // name written on the form, e.g. Vinnie
  company: string;       // contractor's company, e.g. KANDV87
  salesManager: string;  // e.g. M. Turner
  fullName?: string;     // travel report: the subbie's full name
  yardAddress?: string;  // travel report: where the day starts and ends
}

const BLUE = rgb(0.08, 0.22, 0.78);
const LINE_Y = [232, 253, 274, 296, 317, 338];
const TICK: Record<string, [number, number]> = {
  void: [533, 125], install: [423, 146], guard_rail: [533, 143],
  dismantle: [423, 167], platform: [533, 164], ground_up: [531, 182],
};

const ASSETS = path.join(process.cwd(), "assets");
let cache: { form: Uint8Array; font: Uint8Array } | null = null;
async function assets() {
  if (!cache) {
    const [form, font] = await Promise.all([fs.readFile(path.join(ASSETS, "form.pdf")), fs.readFile(path.join(ASSETS, "hand.ttf"))]);
    cache = { form, font };
  }
  return cache;
}

/** "2026-12-04" -> "04/12/2026" */
export const auDate = (iso: string) => iso.split("-").reverse().join("/");

type PdfOpts = {
  date: string; runSheetNo?: string; claim: ClaimResult; rules: Rules;
  profile: FormProfile; companyName?: string; signaturePng?: Uint8Array | null;
};

/** The claim PDF in the company's chosen look. */
export async function buildClaimPdf(opts: PdfOpts): Promise<Uint8Array> {
  if (opts.rules.claimForm === "apr-form") return buildFormPdf(opts);
  const p = opts.profile;
  return buildReportPdf({
    date: opts.date, claim: opts.claim, rules: opts.rules, signaturePng: opts.signaturePng,
    people: { fullName: p.fullName || p.formName, business: p.company, yardAddress: p.yardAddress || "", companyName: opts.companyName || "" },
  });
}

/** The paper Additional Payment Request Form, filled in. */
export async function buildFormPdf(opts: PdfOpts): Promise<Uint8Array> {
  const { claim, profile, rules } = opts;
  const { form, font } = await assets();
  const doc = await PDFDocument.load(form);
  doc.registerFontkit(fontkit);
  const hand = await doc.embedFont(font, { subset: true });
  const sig = opts.signaturePng ? await doc.embedPng(opts.signaturePng) : null;

  // The form has room for 5 legs. Longer days carry on onto another copy of the form; totals go on the last one.
  const per = Math.max(1, rules.maxLegsPerForm);
  const chunks: ClaimResult["legs"][] = [];
  for (let i = 0; i < Math.max(1, claim.legs.length); i += per) chunks.push(claim.legs.slice(i, i + per));
  if (chunks.length > 1) {
    const copies = await doc.copyPages(doc, Array(chunks.length - 1).fill(0));
    copies.forEach(p => doc.addPage(p));
  }
  const pages = doc.getPages();

  chunks.forEach((legs, pi) => {
    const page = pages[pi], H = page.getHeight(), last = pi === chunks.length - 1;
    const write = (x: number, yTop: number, text: string, maxW?: number, size = 11) => {
      if (maxW) while (hand.widthOfTextAtSize(text, size) > maxW && size > 6) size -= 0.25;
      page.drawText(text, { x, y: H - yTop, size, font: hand, color: BLUE });
    };

    // Header
    write(262, 47, claim.stops.map(s => s.jobNo).filter(Boolean).join(" / "), 282);
    write(282, 75, claim.builders.join(" / "), 262);
    write(264, 103, siteAddresses(claim, hand, 282), 282);
    write(112, 138, profile.salesManager);
    write(149, 161, profile.company);
    write(105, 187, auDate(opts.date));

    // One line per leg
    legs.forEach((l, i) => {
      const y = LINE_Y[i];
      write(60, y, l.label, 200);
      write(268, y, `${l.km} km`);
      write(318, y, `${l.mins} mins`);
      write(378, y, `(+${l.plus})`);
    });
    const n = legs.length;
    if (!last) {
      write(60, LINE_Y[n], `Continued on page ${pi + 2} of ${chunks.length}`);
    } else {
      const what = claim.paidLegs === claim.legs.length ? "legs" : "legs over 30 min";
      const rate = rules.centsPerMin === 100 ? "$1/min" : `$${(rules.centsPerMin / 100).toFixed(2)}/min`;
      const tot = `Total ${claim.totalMins} mins - ${claim.freeMins} mins (${claim.paidLegs} ${what} x ${rules.freeMinsPerLeg} min) = ${claim.paidMins} mins @ ${rate}`;
      const route = "Route as per Run Sheet #" + (opts.runSheetNo || "") + (chunks.length > 1 ? `   (page ${pi + 1} of ${chunks.length})` : "");
      if (n + 2 > LINE_Y.length) write(60, LINE_Y[n], tot + "   " + route, 470);
      else { write(60, LINE_Y[n], tot, 470); write(60, LINE_Y[n + 1], route); }

      // Bottom
      write(183, 365, `${claim.totalMins} - ${claim.freeMins}`);
      write(181, 390, (claim.amountCents / 100).toFixed(2));
    }
    write(286, 381, auDate(opts.date).slice(0, 5));
    write(378, 380, profile.formName);

    drawTicks(page, claim.ticks, H);

    if (sig) {
      let h = 30, w = (h * sig.width) / sig.height;
      if (w > 110) { w = 110; h = (w * sig.height) / sig.width; }
      page.drawImage(sig, { x: 474, y: H - 385, width: w, height: h });
    }
  });
  return doc.save();
}

/** Short addresses joined by " / ". If they don't fit, drop the "Lot 123," part first. */
function siteAddresses(claim: ClaimResult, font: PDFFont, maxW: number) {
  const full = claim.stops.map(s => s.address).join(" / ");
  if (font.widthOfTextAtSize(full, 9) <= maxW) return full;
  return claim.stops.map(s => s.address.replace(/^(lot|unit)\s*\w+,?\s*/i, "")).join(" / ");
}

function drawTicks(page: PDFPage, ticks: string[], H: number) {
  for (const k of ticks) {
    const p = TICK[k];
    if (!p) continue;
    const [x, yt] = p, y = H - yt;
    const o = { thickness: 1.6, color: BLUE, lineCap: LineCapStyle.Round };
    page.drawLine({ start: { x: x - 5, y: y + 1 }, end: { x: x - 1, y: y - 5 }, ...o });
    page.drawLine({ start: { x: x - 1, y: y - 5 }, end: { x: x + 7, y: y + 9 }, ...o });
  }
}

export { claimFileName } from "./names";
