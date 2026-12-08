import { describe, it, expect, vi, afterEach } from "vitest";
vi.mock("server-only", () => ({}));
import { nextWeekdayAt, tomtomLegs, goodHit } from "./tomtom";
import { plausibleRoute } from "./engine";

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
        const suburb = decodeURIComponent(u).includes("Newcomb") ? "Newcomb" : "Tarneit";
        const pos = suburb === "Newcomb" ? { lat: -38.17, lon: 144.39 } : { lat: -37.85, lon: 144.64 };
        return new Response(JSON.stringify({ results: missing ? [] : [{ type: "Point Address", position: pos, address: { countrySubdivision: "Victoria", countrySubdivisionCode: "VIC", municipalitySubdivision: suburb } }] }));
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

describe("TomTom wrong-place guard (8 Dec: Stockwhip Dr, Truganina came out 3,711 km away)", () => {
  const vic = { type: "Point Address", position: { lat: -37.7527, lon: 144.6727 }, address: { countrySubdivision: "Victoria", countrySubdivisionCode: "VIC", municipalitySubdivision: "Truganina", freeformAddress: "14 Stockwhip Drive, Truganina, VIC, 3029" } };
  it("accepts the right street in the right suburb", () => {
    expect(goodHit(vic, "Truganina")).toBe(true);
  });
  it("rejects a same-named street in another state", () => {
    expect(goodHit({ ...vic, position: { lat: -19.26, lon: 146.8 }, address: { countrySubdivision: "Queensland", countrySubdivisionCode: "QLD", municipalitySubdivision: "Townsville" } }, "Truganina")).toBe(false);
  });
  it("rejects another suburb, and the middle of a suburb instead of a street", () => {
    expect(goodHit({ ...vic, address: { ...vic.address, municipalitySubdivision: "Tarneit", freeformAddress: "14 Stockwhip Drive, Tarneit" } }, "Truganina")).toBe(false);
    expect(goodHit({ ...vic, type: "Geography" }, "Truganina")).toBe(false);
  });
  it("never lets a 3,711 km or 120 km/h leg count", () => {
    expect(plausibleRoute({ km: 3711, peakMins: 2307 })).toBe(false);
    expect(plausibleRoute({ km: 100, peakMins: 45 })).toBe(false);
    expect(plausibleRoute({ km: 61, peakMins: 68 })).toBe(true);
    expect(plausibleRoute({ km: 3, peakMins: 8 })).toBe(true);
  });
  it("drops a TomTom route that winds far more than the straight line", async () => {
    process.env.TOMTOM_API_KEY = "test";
    vi.stubGlobal("fetch", vi.fn(async (u: string) => u.includes("/geocode/")
      ? new Response(JSON.stringify({ results: [{ ...vic, address: { ...vic.address, municipalitySubdivision: decodeURIComponent(u).includes("Tarneit") ? "Tarneit" : "Truganina" }, position: decodeURIComponent(u).includes("Tarneit") ? { lat: -37.8089, lon: 144.6802 } : vic.position }] }))
      : new Response(JSON.stringify({ routes: [{ summary: { lengthInMeters: 3711000, travelTimeInSeconds: 138420 } }] }))));
    expect(await tomtomLegs([{ fromAddress: "Lot 1709, 2 Torenia Dr, Tarneit", toAddress: "Lot 216, 14 Stockwhip Dr, Truganina" }], "08:00")).toEqual([null]);
    vi.unstubAllGlobals(); delete process.env.TOMTOM_API_KEY;
  });
});
