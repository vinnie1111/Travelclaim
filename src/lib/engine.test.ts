import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { computeClaim, factorMins, formJobNo, DEFAULT_RULES, type Job } from "./engine";
import { STAR_ROUTES } from "./star-routes";

export const yard = { suburb: "Newcomb", address: "151 Bellarine Hwy, Newcomb VIC 3219" };
const dir = path.join(__dirname, "fixtures");
type Day = { date: string; expectedCents: number; jobs: Job[] };
const days: Day[] = fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
const day = (d: string) => days.find(x => x.date === d)!;
const job = (o: Partial<Job>): Job => ({ jobNo: "", builder: "X", address: "", suburb: "", product: "HOP", direction: "install", rectification: false, ...o });

describe("Vinnie's real claims", () => {
  for (const d of days) {
    it(`${d.date} = $${d.expectedCents / 100}`, () => {
      const r = computeClaim(d.jobs, yard, STAR_ROUTES, DEFAULT_RULES);
      expect(r.missing).toEqual([]);
      expect(r.amountCents).toBe(d.expectedCents);
    });
  }
  it("04/12 legs match the claim form", () => {
    const r = computeClaim(day("2026-12-04").jobs, yard, STAR_ROUTES);
    expect(r.legs.map(l => [l.label, l.km, l.mins, l.plus])).toEqual([
      ["Yard (Newcomb) > Werribee", 55, 59, 29],
      ["Werribee > Manor Lakes", 9, 17, 0],
      ["Manor Lakes > Fraser Rise", 40, 49, 19],
      ["Fraser Rise > Yard (Newcomb)", 85, 90, 60],
    ]);
    expect(r.stops.map(s => s.jobNo)).toEqual(["VK0114300002", "VK0099100008", "VK0122800005"]);
    expect(r.totalMins).toBe(198);
    expect(r.freeMins).toBe(90);
    expect([...r.ticks].sort()).toEqual(["dismantle", "guard_rail", "install", "platform"]);
  });
});

describe("rules", () => {
  it("rounds half up after 95%", () => {
    expect(factorMins(70, 95)).toBe(67);
    expect(factorMins(62, 95)).toBe(59);
    expect(factorMins(115, 95)).toBe(109);
  });
  it("drops the 2-letter prefix", () => expect(formJobNo("PFVK0108700008")).toBe("VK0108700008"));
  it("leaves rectifications off and routes around them", () => {
    const jobs = day("2026-11-30").jobs.map(j => (j.suburb === "Deanside" ? { ...j, rectification: true } : j));
    const r = computeClaim(jobs, yard, STAR_ROUTES);
    expect(r.skipped).toHaveLength(1);
    expect(r.missing.map(l => l.label)).toEqual(["Tarneit > Weir Views"]);
  });
  it("no claim when every job is a rectification", () => {
    const r = computeClaim(day("2026-12-03").jobs.map(j => ({ ...j, rectification: true })), yard, STAR_ROUTES);
    expect(r.legs.length).toBe(0);
    expect(r.amountCents).toBe(0);
  });
  it("short legs earn nothing and take nothing away", () => {
    const r = computeClaim(
      [job({ address: "1 A St, Werribee", suburb: "Werribee" }), job({ address: "2 B St, Manor Lakes", suburb: "Manor Lakes" })],
      yard,
      [...STAR_ROUTES, { from: "Manor Lakes", to: "Newcomb", km: 50, peakMins: 60, twoWay: false }],
    );
    expect(r.legs[1].plus).toBe(0);
    expect(r.amountCents).toBe((59 - 30 + 57 - 30) * 100);
  });
});
