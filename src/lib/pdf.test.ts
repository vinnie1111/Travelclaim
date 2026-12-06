import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { computeClaim, DEFAULT_RULES, type Job } from "./engine";
import { STAR_ROUTES } from "./star-routes";
import { buildClaimPdf, claimFileName } from "./pdf";

const yard = { suburb: "Newcomb", address: "151 Bellarine Hwy, Newcomb VIC 3219" };
const profile = { formName: "Vinnie", company: "KANDV87", salesManager: "M. Turner" };
const dir = path.join(__dirname, "fixtures");
const out = process.env.PDF_OUT || path.join(os.tmpdir(), "travelclaim-pdfs");

describe("claim PDF", () => {
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json"))) {
    it(`builds ${f}`, async () => {
      const d: { date: string; jobs: Job[] } = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      const claim = computeClaim(d.jobs, yard, STAR_ROUTES);
      const bytes = await buildClaimPdf({ date: d.date, claim, rules: DEFAULT_RULES, profile });
      const doc = await PDFDocument.load(bytes);
      expect(doc.getPageCount()).toBe(1);
      fs.mkdirSync(out, { recursive: true });
      fs.writeFileSync(path.join(out, claimFileName(d.date)), bytes);
    });
  }
});

describe("long days", () => {
  it("puts more than 5 legs onto a second copy of the form, totals on the last page", async () => {
    const subs = ["Werribee", "Tarneit", "Truganina", "Manor Lakes", "Fraser Rise", "Deanside"];
    const jobs = subs.map((s, i) => ({ jobNo: `PFVK00000000${i}`, builder: "X", address: `${i + 1} Test St, ${s}`, suburb: s, product: "HOP", direction: "install" as const, rectification: false }));
    const routes = [...STAR_ROUTES, ...subs.flatMap((a, i) => [{ from: a, to: subs[i + 1] ?? "Newcomb", km: 20, peakMins: 40, twoWay: false }, { from: "Newcomb", to: a, km: 50, peakMins: 60, twoWay: false }])];
    const claim = computeClaim(jobs, yard, routes);
    expect(claim.legs.length).toBe(7);
    expect(claim.missing.length).toBe(0);
    const bytes = await buildClaimPdf({ date: "2026-12-07", claim, rules: DEFAULT_RULES, profile });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, "long-day.pdf"), bytes);
  });
});
