// The made-up company, people, sites and drive times behind the "Try the demo" sandbox.
// Nothing here is real: no real company, contractor or job. Plain data and plain functions
// (no database), so it can be tested. The claim maths still comes only from the engine.
import { DEFAULT_RULES, type Job, type Route, type Rules } from "../engine";

export const DEMO_COMPANY = "Demo Scaffolding Co";
export const DEMO_RULES: Rules = { ...DEFAULT_RULES, claimForm: "report", hasPaperForm: false };
export const DEMO_EMAIL_DOMAIN = "demo.travelclaimapp.com"; // no mailbox: nothing is ever sent there

type LatLng = [number, number];

/** Suburbs the demo jobs are in (approximate centres). */
const SUBURBS: Record<string, LatLng> = {
  "Armstrong Creek": [-38.23, 144.375], "Mount Duneed": [-38.24, 144.335], "Charlemont": [-38.21, 144.36],
  "Werribee": [-37.9, 144.66], "Manor Lakes": [-37.873, 144.585], "Wyndham Vale": [-37.893, 144.62],
  "Truganina": [-37.815, 144.735], "Tarneit": [-37.835, 144.69], "Williams Landing": [-37.862, 144.745],
  "Point Cook": [-37.91, 144.75], "Deanside": [-37.735, 144.7], "Fraser Rise": [-37.712, 144.712],
  "Aintree": [-37.715, 144.668], "Rockbank": [-37.729, 144.65], "Weir Views": [-37.715, 144.56],
  "Lara": [-38.021, 144.405], "Laverton North": [-37.828, 144.795], "Melton": [-37.685, 144.585],
  "Hoppers Crossing": [-37.878, 144.7],
};

export interface DemoSite { address: string; suburb: string; at: LatLng }

const site = (street: string, suburb: string, dLat: number, dLng: number): DemoSite =>
  ({ address: `${street}, ${suburb}`, suburb, at: [SUBURBS[suburb][0] + dLat, SUBURBS[suburb][1] + dLng] });

/** Two building sites in each suburb (made-up street numbers). */
export const SITES: DemoSite[] = [
  site("14 Banksia Cres", "Armstrong Creek", 0.004, -0.006), site("7 Saltbush Way", "Armstrong Creek", -0.006, 0.008),
  site("22 Ridgeback Rd", "Mount Duneed", 0.003, 0.004), site("5 Ironbark St", "Mount Duneed", -0.004, -0.005),
  site("31 Lomandra Dr", "Charlemont", 0.004, 0.002), site("9 Kurrajong Cl", "Charlemont", -0.003, -0.004),
  site("18 Wattlebird Ave", "Werribee", 0.006, -0.01), site("3 Heathland Ct", "Werribee", -0.008, 0.009),
  site("41 Callistemon Rd", "Manor Lakes", 0.005, 0.004), site("12 Paperbark Pl", "Manor Lakes", -0.004, -0.006),
  site("8 Blackwood St", "Wyndham Vale", 0.004, 0.005), site("27 Silvergum Dr", "Wyndham Vale", -0.005, -0.004),
  site("16 Corella Cres", "Truganina", 0.006, -0.008), site("4 Tallowwood Rd", "Truganina", -0.007, 0.009),
  site("33 Riverstone Dr", "Tarneit", 0.005, 0.006), site("11 Grevillea Ct", "Tarneit", -0.006, -0.007),
  site("6 Harbourview Pde", "Williams Landing", 0.003, -0.004), site("19 Jetty Way", "Williams Landing", -0.004, 0.004),
  site("25 Seagrass Cres", "Point Cook", 0.005, -0.006), site("2 Tidewater St", "Point Cook", -0.006, 0.007),
  site("10 Stonehaven Dr", "Deanside", 0.004, 0.004), site("38 Bluestone Rd", "Deanside", -0.004, -0.005),
  site("15 Fernleaf Ave", "Fraser Rise", 0.004, -0.004), site("21 Kestrel Way", "Fraser Rise", -0.005, 0.005),
  site("7 Sandstone Ct", "Aintree", 0.004, 0.004), site("29 Granite Pl", "Aintree", -0.004, -0.004),
  site("13 Prairie Rd", "Rockbank", 0.004, -0.005), site("5 Haystack St", "Rockbank", -0.005, 0.004),
  site("17 Riverbend Dr", "Weir Views", 0.004, 0.006), site("40 Willowtree Cres", "Weir Views", -0.005, -0.005),
];

export interface DemoPerson {
  key: string; full_name: string; form_name: string; business: string;
  yard_suburb: string; yard_address: string; yard: LatLng; areas: string[]; role: "contractor" | "admin";
}

/** The office login the visitor starts as. */
export const OFFICE: DemoPerson = {
  key: "office", full_name: "Alex Morgan", form_name: "Alex", business: DEMO_COMPANY,
  yard_suburb: "", yard_address: "", yard: [0, 0], areas: [], role: "admin",
};

/** Four made-up contractors, each based in a different yard and working their own patch. */
export const CONTRACTORS: DemoPerson[] = [
  { key: "sam", full_name: "Sam Riley", form_name: "Sam", business: "Coastline Access", role: "contractor",
    yard_suburb: "Lara", yard_address: "8 Depot Rd, Lara", yard: [-38.025, 144.41],
    areas: ["Werribee", "Manor Lakes", "Wyndham Vale", "Tarneit", "Truganina", "Point Cook"] },
  { key: "dan", full_name: "Dan Kowalski", form_name: "Dan", business: "DK Height Services", role: "contractor",
    yard_suburb: "Laverton North", yard_address: "15 Foundry Rd, Laverton North", yard: [-37.83, 144.79],
    areas: ["Fraser Rise", "Deanside", "Aintree", "Rockbank", "Weir Views", "Manor Lakes"] },
  { key: "priya", full_name: "Priya Nair", form_name: "Priya", business: "Nair Platforms", role: "contractor",
    yard_suburb: "Melton", yard_address: "22 Workshop Rd, Melton", yard: [-37.69, 144.58],
    areas: ["Point Cook", "Williams Landing", "Werribee", "Tarneit", "Truganina", "Wyndham Vale"] },
  { key: "josh", full_name: "Josh Walker", form_name: "Josh", business: "Walker Scaffold Hire", role: "contractor",
    yard_suburb: "Hoppers Crossing", yard_address: "9 Trade Pl, Hoppers Crossing", yard: [-37.875, 144.705],
    areas: ["Armstrong Creek", "Mount Duneed", "Charlemont", "Werribee", "Manor Lakes", "Wyndham Vale"] },
];

export const PEOPLE = [OFFICE, ...CONTRACTORS];

const BUILDERS = ["Redgum Ridge Homes", "Oakline Homes", "Saltbush Builders", "Kestrel Lane Homes", "Harbourstone Homes"];
const PRODUCTS = ["Platform", "Guard rail", "Platform", "Guard rail", "Void", "Ground up"];

/** Straight-line km between two points. */
function crowKm(a: LatLng, b: LatLng) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** A believable peak-hour drive: roads wind a bit, short hops are slow, freeway legs are quicker. */
export function demoDrive(a: LatLng, b: LatLng) {
  const km = Math.max(2, Math.round(crowKm(a, b) * 1.32));
  const kmh = km < 10 ? 30 : km < 25 ? 38 : 52;
  return { km, peakMins: Math.round(6 + (km * 60) / kmh) };
}

/** Every drive the demo can need: each yard to each site in its patch (both ways), and site to site. */
export function demoRoutes(): Route[] {
  const out: Route[] = [];
  for (const c of CONTRACTORS) {
    for (const s of SITES.filter(x => c.areas.includes(x.suburb))) {
      const d = demoDrive(c.yard, s.at);
      out.push({ from: c.yard_suburb, to: s.address, km: d.km, peakMins: d.peakMins, twoWay: true, source: "saved" });
    }
  }
  for (let i = 0; i < SITES.length; i++) {
    for (let j = i + 1; j < SITES.length; j++) {
      const d = demoDrive(SITES[i].at, SITES[j].at);
      out.push({ from: SITES[i].address, to: SITES[j].address, km: d.km, peakMins: d.peakMins, twoWay: true, source: "saved" });
    }
  }
  return out;
}

/** Small seeded random numbers, so every demo looks the same apart from its dates. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

/** "2026-12-10" plus n days. */
export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
};
const weekday = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay(); // 0 Sunday .. 6 Saturday

/** Today's date in Melbourne. */
export const melbourneToday = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });

/** Monday of the week that `iso` is in. */
export const mondayOf = (iso: string) => addDays(iso, -((weekday(iso) + 6) % 7));

let jobSeq = 0;
function job(r: () => number, s: DemoSite, extra: Partial<Job> = {}): Job {
  jobSeq++;
  return {
    jobNo: `J${String(24000 + jobSeq * 7 + Math.floor(r() * 5)).padStart(5, "0")}`,
    builder: BUILDERS[Math.floor(r() * BUILDERS.length)], address: s.address, suburb: s.suburb,
    product: PRODUCTS[Math.floor(r() * PRODUCTS.length)], direction: r() < 0.55 ? "install" : "dismantle", rectification: false,
    ...extra,
  };
}

/** One day's run sheet for a contractor: 2 to 4 sites in their patch, sometimes two jobs at one site or a rectification. */
export function demoRunSheet(r: () => number, c: DemoPerson): Job[] {
  const sites = SITES.filter(s => c.areas.includes(s.suburb));
  const n = 2 + Math.floor(r() * 3);
  const jobs: Job[] = [];
  let last: DemoSite | null = null;
  for (let i = 0; i < n; i++) {
    let s = sites[Math.floor(r() * sites.length)];
    for (let t = 0; t < 5 && last && s.address === last.address; t++) s = sites[Math.floor(r() * sites.length)];
    jobs.push(job(r, s));
    if (r() < 0.18) jobs.push(job(r, s, { product: "Guard rail" }));      // second job at the same site = same stop
    if (r() < 0.06) jobs.push(job(r, s, { rectification: true }));       // left off the claim
    last = s;
  }
  return jobs.map((j, i) => ({ ...j, row: i + 1 }));
}

export interface DemoDay { person: string; date: string; jobs: Job[] }

/**
 * About four weeks of work up to yesterday (Melbourne), weekdays only. Each contractor works most days.
 * The same seed gives the same jobs; only the dates move with today.
 */
export function demoDays(today: string, weeks = 4): DemoDay[] {
  jobSeq = 0;
  const r = rng(20261210);
  const start = addDays(mondayOf(today), -7 * (weeks - 1));
  const out: DemoDay[] = [];
  for (let d = start; d < today; d = addDays(d, 1)) {
    if (weekday(d) === 0 || weekday(d) === 6) continue;
    for (const c of CONTRACTORS) {
      const works = r() < 0.82;
      const jobs = demoRunSheet(r, c);
      if (works) out.push({ person: c.key, date: d, jobs });
    }
  }
  return out;
}

/** Run sheets a visitor can try on New claim (uploads are off in the demo). Dated today. */
export function demoSamples(personKey: string, today: string): { label: string; date: string; jobs: Job[] }[] {
  const c = CONTRACTORS.find(x => x.key === personKey) ?? CONTRACTORS[0];
  const r = rng(77 + CONTRACTORS.indexOf(c));
  jobSeq = 500;
  return [0, 1].map(i => {
    const jobs = demoRunSheet(r, c).slice(0, 3 + i);
    return { label: i ? "Busy day" : "Normal day", date: today, jobs: jobs.map((j, k) => ({ ...j, row: k + 1 })) };
  });
}
