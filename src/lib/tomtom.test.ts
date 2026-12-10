import { describe, it, expect, vi, afterEach } from "vitest";
vi.mock("server-only", () => ({}));
import { nextWeekdayAt, tomtomLegs, goodHit, geocode, splitAddress, lessExact, weekdayOf } from "./tomtom";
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
    expect(out).toEqual([{ km: 61, peakMins: 68, accuracy: "exact" }, { km: 61, peakMins: 68, accuracy: "exact" }, null]);
    const geo = urls.filter(u => u.includes("/geocode/"));
    expect(geo).toHaveLength(6); // Newcomb, Lot 5 Tista, Tista, then Nowhere 3 ways (address, street, suburb)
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

describe("Step-down when the map doesn't know a new estate address yet", () => {
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.TOMTOM_API_KEY; });
  const vicAddr = (suburb: string) => ({ countrySubdivision: "Victoria", countrySubdivisionCode: "VIC", municipalitySubdivision: suburb });
  // A fake map that knows Torenia Dr's number, Stockwhip Dr only as a street, Brand New Cct not at all.
  function fakeMap() {
    vi.stubGlobal("fetch", vi.fn(async (u: string) => {
      const q = decodeURIComponent(u);
      if (q.includes("/geocode/")) {
        let results: object[] = [];
        if (q.includes("Torenia")) results = [{ type: "Point Address", position: { lat: -37.8089, lon: 144.6802 }, address: vicAddr("Tarneit") }];
        else if (q.includes("Stockwhip")) results = [{ type: "Street", position: { lat: -37.7527, lon: 144.6727 }, address: vicAddr("Truganina") }];
        else if (q.includes("entityTypeSet=MunicipalitySubdivision") && q.includes("Truganina")) results = [{ type: "Geography", position: { lat: -37.80, lon: 144.73 }, address: vicAddr("Truganina") }];
        else if (q.includes("Bellarine")) results = [{ type: "Street", position: { lat: -38.171, lon: 144.393 }, address: vicAddr("Newcomb") }];
        return new Response(JSON.stringify({ results }));
      }
      return new Response(JSON.stringify({ routes: [{ summary: { lengthInMeters: 12000, travelTimeInSeconds: 1320 } }] }));
    }));
  }
  it("splits lot, number, street and suburb", () => {
    expect(splitAddress("Lot 216, 14 Stockwhip Dr, Truganina")).toMatchObject({ street: "14 Stockwhip Dr", name: "Stockwhip Dr", suburb: "Truganina", hasNumber: true });
    expect(splitAddress("3A Tista Cl, Tarneit").name).toBe("Tista Cl");
  });
  it("exact number, then street only, then suburb centre", async () => {
    process.env.TOMTOM_API_KEY = "test"; fakeMap();
    expect(await geocode("Lot 1709, 2 Torenia Dr, Tarneit")).toMatchObject({ accuracy: "exact" });
    expect(await geocode("Lot 216, 14 Stockwhip Dr, Truganina")).toMatchObject({ accuracy: "street" });
    expect(await geocode("Lot 9, 7 Brand New Cct, Truganina")).toMatchObject({ accuracy: "suburb", lat: -37.80 });
    expect(await geocode("1 Nowhere St, Atlantis")).toBeNull();
  });
  it("a leg is only as exact as its job ends; the yard doesn't count", async () => {
    process.env.TOMTOM_API_KEY = "test"; fakeMap();
    const out = await tomtomLegs([
      { fromAddress: "Lot 1709, 2 Torenia Dr, Tarneit", toAddress: "Lot 216, 14 Stockwhip Dr, Truganina" },
      { fromAddress: "Lot 216, 14 Stockwhip Dr, Truganina", toAddress: "151 Bellarine Hwy, Newcomb", toYard: true },
      { fromAddress: "151 Bellarine Hwy, Newcomb", toAddress: "Lot 1709, 2 Torenia Dr, Tarneit", fromYard: true },
    ], "08:00");
    expect(out.map(o => o?.accuracy)).toEqual(["street", "street", "exact"]);
  });
});

describe("Fresh lookups use the work date's weekday", () => {
  it("reads the weekday of the run sheet date, Tuesday when there's none", () => {
    expect(weekdayOf("2026-12-08")).toBe("Tue");
    expect(weekdayOf("2026-12-11")).toBe("Fri");
    expect(weekdayOf("2026-12-12")).toBe("Sat");
    expect(weekdayOf("")).toBe("Tue");
  });
  it("asks TomTom for the next one of that weekday", () => {
    // Wed 9 Dec 2026 (Melbourne): next Friday is 11 Dec, next Wednesday is 16 Dec (never today)
    expect(nextWeekdayAt("08:00", new Date("2026-12-08T22:00:00Z"), "Fri")).toBe("2026-12-11T08:00:00+11:00");
    expect(nextWeekdayAt("08:00", new Date("2026-12-08T22:00:00Z"), "Wed")).toBe("2026-12-16T08:00:00+11:00");
  });
  it("a fresh find that's rougher than the saved one is ignored", () => {
    expect(lessExact("suburb", "exact")).toBe(true);
    expect(lessExact("street", "exact")).toBe(true);
    expect(lessExact("exact", "street")).toBe(false);
    expect(lessExact("street", "street")).toBe(false);
  });
});
