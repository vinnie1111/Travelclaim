import { describe, it, expect } from "vitest";
import { computeClaim, plausibleRoute } from "../engine";
import { CONTRACTORS, DEMO_RULES, demoDays, demoRoutes, demoSamples, mondayOf, PEOPLE } from "./data";

const routes = demoRoutes();
const yardOf = (key: string) => {
  const c = CONTRACTORS.find(x => x.key === key)!;
  return { suburb: c.yard_suburb, address: c.yard_address };
};

describe("demo sandbox data", () => {
  const days = demoDays("2026-12-10");

  it("covers four weeks of weekdays up to yesterday", () => {
    expect(days.length).toBeGreaterThan(50);
    expect(days.every(d => d.date < "2026-12-10" && d.date >= mondayOf("2026-12-10").replace("12-07", "11-16"))).toBe(true);
    expect(days.some(d => ["2026-12-13", "2026-12-12"].includes(d.date))).toBe(false); // no weekends
  });

  it("every demo day has a time for every leg, and believable totals", () => {
    for (const d of days) {
      const c = computeClaim(d.jobs, yardOf(d.person), routes, DEMO_RULES);
      expect(c.missing).toEqual([]);
      expect(c.legs.some(l => l.check || l.guessed)).toBe(false);
      expect(c.amountCents).toBeGreaterThanOrEqual(0);
      expect(c.amountCents).toBeLessThan(25000);
    }
    const total = days.reduce((s, d) => s + computeClaim(d.jobs, yardOf(d.person), routes, DEMO_RULES).amountCents, 0);
    expect(total / days.length).toBeGreaterThan(1500); // most days earn something
  });

  it("drive times are all plausible", () => {
    expect(routes.every(r => plausibleRoute(r))).toBe(true);
  });

  it("sample run sheets work for every contractor", () => {
    for (const c of CONTRACTORS) {
      for (const s of demoSamples(c.key, "2026-12-10")) {
        const claim = computeClaim(s.jobs, yardOf(c.key), routes, DEMO_RULES);
        expect(claim.missing).toEqual([]);
        expect(claim.legs.length).toBeGreaterThan(1);
      }
    }
  });

  it("is the same every time apart from dates", () => {
    expect(JSON.stringify(demoDays("2026-12-10"))).toBe(JSON.stringify(days));
  });

  it("never names a real company or person from the live app", () => {
    const text = JSON.stringify({ PEOPLE, days }).toLowerCase();
    for (const bad of ["star", "vinnie", "o'brien", "kandv", "carlisle", "subbie"]) expect(text).not.toContain(bad);
  });
});
