import { describe, it, expect, vi, afterEach } from "vitest";
vi.mock("server-only", () => ({}));
import { nextWeekdayAt, tomtomLegs } from "./tomtom";

describe("TomTom traffic time", () => {
  it("picks the next Tuesday at the company's time, in Melbourne daylight saving", () => {
    // Wed 9 Dec 2026 (Melbourne) -> Tue 15 Dec, AEDT +11:00
    expect(nextWeekdayAt("08:00", new Date("2026-12-08T22:00:00Z"))).toBe("2026-12-15T08:00:00+11:00");
  });
  it("uses +10:00 in winter and never today", () => {
    // Tue 9 Jun 2026 (Melbourne) -> the Tuesday after
    expect(nextWeekdayAt("07:30", new Date("2026-06-09T01:00:00Z"))).toBe("2026-06-16T07:30:00+10:00");
  });
  it("falls back to 8 AM for a bad time", () => {
    expect(nextWeekdayAt("", new Date("2026-12-08T22:00:00Z"))).toBe("2026-12-15T08:00:00+11:00");
  });
});

describe("TomTom legs", () => {
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.TOMTOM_API_KEY; });
  it("geocodes each address once, routes as a truck at the traffic time, rounds km and minutes", async () => {
    process.env.TOMTOM_API_KEY = "test";
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string) => {
      urls.push(u);
      if (u.includes("/geocode/")) {
        const missing = u.includes("Nowhere");
        return new Response(JSON.stringify({ results: missing ? [] : [{ position: { lat: -37.8, lon: 144.6 } }] }));
      }
      return new Response(JSON.stringify({ routes: [{ summary: { lengthInMeters: 61127, travelTimeInSeconds: 4083 } }] }));
    }));
    const out = await tomtomLegs([
      { fromAddress: "151 Bellarine Hwy, Newcomb", toAddress: "Lot 5, 3 Tista Cl, Tarneit" },
      { fromAddress: "3 Tista Cl, Tarneit", toAddress: "151 Bellarine Hwy, Newcomb" },
      { fromAddress: "1 Nowhere St, Nowhere", toAddress: "151 Bellarine Hwy, Newcomb" },
    ], "08:00");
    expect(out).toEqual([{ km: 61, peakMins: 68 }, { km: 61, peakMins: 68 }, null]);
    const geo = urls.filter(u => u.includes("/geocode/"));
    expect(geo).toHaveLength(4); // Newcomb, Lot 5 Tista, Tista, Nowhere
    expect(geo.some(u => decodeURIComponent(u).includes("Lot 5"))).toBe(false); // lot numbers aren't street addresses
    const route = urls.find(u => u.includes("calculateRoute"))!;
    expect(route).toContain("traffic=true");
    expect(route).toContain("vehicleMaxSpeed=100");
    expect(decodeURIComponent(route)).toMatch(/departAt=\d{4}-\d{2}-\d{2}T08:00:00\+1[01]:00/);
  });
});
