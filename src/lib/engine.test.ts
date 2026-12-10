import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { computeClaim, factorMins, formJobNo, DEFAULT_RULES, queryExtra, approximateRoute, type Job } from "./engine";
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
      [...STAR_ROUTES, { from: "Werribee", to: "Manor Lakes", km: 9, peakMins: 18, twoWay: false },
        { from: "Manor Lakes", to: "Newcomb", km: 50, peakMins: 60, twoWay: false }],
    );
    expect(r.legs[1].plus).toBe(0);
    expect(r.amountCents).toBe((59 - 30 + 57 - 30) * 100);
  });
});

describe("same-suburb hops (9 Nov: two Tarneit stops, two Manor Lakes stops)", () => {
  const jobs = [
    job({ address: "Lot 1802, 503 Bethany Rd, Tarneit", suburb: "Tarneit" }),
    job({ address: "Lot 926, 40 Hock St, Tarneit", suburb: "Tarneit" }),
    job({ address: "Lot 15519, 105 Spearmint Blvd, Manor Lakes", suburb: "Manor Lakes" }),
    job({ address: "Lot 6423, 62 Wendouree Cres, Manor Lakes", suburb: "Manor Lakes" }),
  ];
  it("never blocks the claim and pays nothing on the local hops", () => {
    const r = computeClaim(jobs, yard, STAR_ROUTES);
    const local = r.legs.filter(l => l.local);
    expect(local.map(l => l.label)).toEqual(["Tarneit > Tarneit", "Manor Lakes > Manor Lakes"]);
    expect(local.every(l => l.guessed && l.plus === 0)).toBe(true);
    expect(r.missing.some(l => l.local)).toBe(false);
  });
  it("uses a saved address-to-address route once it exists (either direction)", () => {
    const saved = [...STAR_ROUTES, { from: "Lot 926, 40 Hock St, Tarneit", to: "Lot 1802, 503 Bethany Rd, Tarneit", km: 4, peakMins: 11, twoWay: true }];
    const leg = computeClaim(jobs, yard, saved).legs[1];
    expect([leg.km, leg.mins, leg.guessed]).toEqual([4, 10, false]);
  });
});

describe("big suburbs (8 Dec: Stockwhip Dr is 12 km from the Woods Rd site, both Truganina)", () => {
  const stockwhip = [job({ address: "Lot 3, 14 Stockwhip Drive, Truganina VIC 3029", suburb: "Truganina" })];
  it("08/12 legs match the claim form", () => {
    const r = computeClaim(day("2026-12-08").jobs, yard, STAR_ROUTES);
    expect(r.legs.map(l => [l.label, l.km, l.mins, l.plus])).toEqual([
      ["Yard (Newcomb) > Tarneit", 63, 67, 37],
      ["Tarneit > Truganina", 12, 21, 0],
      ["Truganina > Yard (Newcomb)", 75, 74, 44],
    ]);
  });
  it("matches a saved address however the run sheet spells it", () => {
    expect(computeClaim(stockwhip, yard, STAR_ROUTES).legs[1].km).toBe(75);
  });
  it("an estimate for one street is never used silently for another street", () => {
    const routes = [...STAR_ROUTES.filter(r => !/Truganina/.test(r.from + r.to)),
      { from: "Truganina", to: "Newcomb", km: 63, peakMins: 70, twoWay: false, source: "estimated" }];
    const r = computeClaim(stockwhip, yard, routes);
    expect(r.legs.map(l => [l.fromKey, l.toKey, l.km, !!l.check])).toEqual([
      ["Newcomb", "Lot 3, 14 Stockwhip Drive, Truganina VIC 3029", null, false],
      ["Lot 3, 14 Stockwhip Drive, Truganina VIC 3029", "Newcomb", 63, true],
    ]);
  });
  it("if this street can't be worked out, borrows another street's time in the same suburbs and flags it", () => {
    const r = computeClaim(stockwhip, yard, STAR_ROUTES.filter(r => !r.from.includes("Stockwhip")));
    expect(r.missing).toEqual([]);
    expect(r.legs.map(l => [l.km, !!l.check])).toEqual([[60, true], [63, true]]);
    expect(computeClaim(day("2026-12-08").jobs, yard, STAR_ROUTES).legs.some(l => l.check)).toBe(false);
  });
  it("a suburb-wide route a person set still applies to any street", () => {
    const r = computeClaim(stockwhip, yard, [...STAR_ROUTES, { from: "Newcomb", to: "Truganina", km: 70, peakMins: 80, twoWay: false, source: "saved" }]);
    expect(r.legs[0].km).toBe(70);
  });
});

describe("return visits", () => {
  const A = { address: "2 Craigavon Dr, Werribee", suburb: "Werribee" }, B = { address: "3 Tista Cl, Tarneit", suburb: "Tarneit" };
  it("same address one after another = one stop", () => {
    expect(computeClaim([job(A), job(A), job(B)], yard, STAR_ROUTES).stops.length).toBe(2);
  });
  it("the same site read two ways (with/without the lot, Road/Rd) is still one stop", () => {
    const r = computeClaim([job({ address: "Lot 7109, 95 Woods Rd, Truganina", suburb: "Truganina" }), job({ address: "95 Woods Road, Truganina", suburb: "Truganina" })], yard, STAR_ROUTES);
    expect(r.stops.length).toBe(1);
    expect(r.amountCents).toBe(7100);
  });
  it("going back to a site later in the day (A > B > A) is its own stop", () => {
    const r = computeClaim([job(A), job(B), job(A)], yard, STAR_ROUTES);
    expect(r.stops.map(s => s.suburb)).toEqual(["Werribee", "Tarneit", "Werribee"]);
    expect(r.legs.length).toBe(4);
  });
  it("a rectification in between doesn't split a stop", () => {
    expect(computeClaim([job(A), job({ ...B, rectification: true }), job(A)], yard, STAR_ROUTES).stops.length).toBe(1);
  });
});

describe("leg queries", () => {
  it("pays every extra minute on a leg already over 30", () => {
    expect(queryExtra(67, 25)).toEqual({ newMins: 92, paidMins: 25, cents: 2500 });
  });
  it("pays only the part over 30 on a short leg", () => {
    expect(queryExtra(21, 15)).toEqual({ newMins: 36, paidMins: 6, cents: 600 });
    expect(queryExtra(21, 5)).toEqual({ newMins: 26, paidMins: 0, cents: 0 });
  });
  it("uses the claim's own rules", () => {
    expect(queryExtra(40, 10, { ...DEFAULT_RULES, centsPerMin: 150 }).cents).toBe(1500);
  });
});

describe("silly saved routes are ignored", () => {
  it("a 3,711 km saved leg doesn't count: the leg needs a time again", () => {
    const jobs: Job[] = [
      { jobNo: "PFVK0114100006", builder: "B", address: "Lot 1709, 2 Torenia Dr, Tarneit", suburb: "Tarneit", product: "HOP", direction: "install", rectification: false },
      { jobNo: "PFVK0119000010", builder: "B", address: "Lot 216, 14 Stockwhip Dr, Truganina", suburb: "Truganina", product: "HOP", direction: "install", rectification: false },
    ];
    const bad = [{ from: "2 Torenia Dr, Tarneit", to: "14 Stockwhip Dr, Truganina", km: 3711, peakMins: 2307, twoWay: false, source: "tomtom" }];
    const r = computeClaim(jobs, { suburb: "Newcomb", address: "151 Bellarine Hwy, Newcomb" }, [...STAR_ROUTES.filter(x => !/Stockwhip/.test(x.from + x.to)), ...bad]);
    const leg = r.legs[1];
    expect(leg.km === 3711).toBe(false);
    expect(r.amountCents).toBeLessThan(20000);
  });
});

describe("street-only or suburb-centre TomTom legs", () => {
  const jobs: Job[] = [{ jobNo: "PFVK0119000010", builder: "B", address: "Lot 216, 14 Stockwhip Dr, Truganina", suburb: "Truganina", product: "HOP", direction: "install", rectification: false }];
  const yard = { suburb: "Newcomb", address: "151 Bellarine Hwy, Newcomb" };
  it("count like any other leg: nothing flagged, nothing blocked (a subbie queries it if unfair)", () => {
    const out = computeClaim(jobs, yard, [
      { from: "Newcomb", to: "14 Stockwhip Dr, Truganina", km: 68, peakMins: 74, twoWay: false, source: "tomtom", accuracy: "suburb" },
      { from: "14 Stockwhip Dr, Truganina", to: "Newcomb", km: 70, peakMins: 76, twoWay: false, source: "tomtom", accuracy: "street" }]);
    expect(out.legs.map(l => l.mins)).toEqual([70, 72]);
    expect(out.legs.some(l => l.check)).toBe(false);
    expect(out.missing).toHaveLength(0);
  });
  it("a TomTom route for one street never stands in for the whole suburb", () => {
    const other: Job[] = [{ ...jobs[0], address: "3 Other St, Truganina" }];
    const out = computeClaim(other, yard, [{ from: "Newcomb", to: "Truganina", km: 68, peakMins: 74, twoWay: false, source: "tomtom" }]);
    expect(out.legs[0].check).toBe(true); // only borrowed (must be worked out), never a straight match
  });
});

describe("Which saved times can ever change for everyone", () => {
  const leg = { fromKey: "2 New Estate Dr, Tarneit", toKey: "Newcomb" };
  const r = (o: object) => ({ from: "2 New Estate Dr, Tarneit", to: "Newcomb", km: 60, peakMins: 70, twoWay: false, ...o });
  it("only a TomTom time whose address was found roughly (street or suburb centre)", () => {
    expect(approximateRoute([r({ source: "tomtom", accuracy: "suburb" })], leg)).not.toBeNull();
    expect(approximateRoute([r({ source: "tomtom", accuracy: "street" })], leg)).not.toBeNull();
  });
  it("never an exact TomTom time, an agreed or hand-added time, or an estimate", () => {
    for (const o of [{ source: "tomtom", accuracy: "exact" }, { source: "reference" }, { source: "saved" }, { source: "estimated" }])
      expect(approximateRoute([r(o)], leg)).toBeNull();
  });
});
