// The claim engine: turns a day's jobs into legs, minutes and dollars.
// All claim maths lives here (see CLAUDE.md rule 2).

export type Direction = "install" | "dismantle";

export interface Job {
  jobNo: string;          // as shown on the run sheet, e.g. PFVK0114300006
  builder: string;        // e.g. Carlisle Homes
  address: string;        // short site address, e.g. Lot 10137, 2 Craigavon Dr, Werribee
  suburb: string;         // e.g. Werribee
  product: string;        // e.g. HOP, FEPS, IGRS
  direction: Direction;   // up arrow = install, down arrow = dismantle
  rectification: boolean; // "job rectification" or "photo rectification"
  row?: number;           // "#N" row number on the run sheet (0 or missing if not shown)
}

export interface Rules {
  freeMinsPerLeg: number;     // unpaid minutes on every leg (Star: 30)
  centsPerMin: number;        // pay for each minute over the free minutes (Star: 100)
  timeFactorPct: number;      // leg time = peak estimate x this % (Star: 95)
  skipRectifications: boolean;
  maxLegsPerForm: number;     // lines available on the paper form (Star: 5)
  trafficTime: string;        // "HH:MM" weekday departure whose usual traffic TomTom uses for new legs
  maxLegKm: number;           // a saved route longer than this is treated as a mistake and worked out again
  claimForm: ClaimForm;       // what the claim PDF looks like (see ClaimForm)
  hasPaperForm: boolean;      // the company has its own paper form on file, so admins may pick "apr-form"
}

/** "report" = the TravelClaim travel report (any company). "apr-form" = the company's own paper
 *  Additional Payment Request Form (assets/form.pdf), filled in blue handwriting. */
export type ClaimForm = "report" | "apr-form";

export const DEFAULT_RULES: Rules = {
  freeMinsPerLeg: 30,
  centsPerMin: 100,
  timeFactorPct: 95,
  skipRectifications: true,
  maxLegsPerForm: 5,
  trafficTime: "08:00",
  maxLegKm: 300,
  claimForm: "report",
  hasPaperForm: false,
};

export interface Route {
  from: string;      // a suburb (suburb-wide route), a street address, or the yard suburb
  to: string;
  km: number;
  peakMins: number;  // peak-traffic minutes, before the time factor
  twoWay: boolean;
  source?: string;   // "reference" | "saved" | "tomtom" | "estimated". Only reference/saved routes match a whole suburb.
  accuracy?: string; // TomTom only: "exact" street number, "street" (number not on the map yet) or "suburb" (street not on the map yet).
                     // Used as normal: a subbie who thinks a leg is unfair queries it with proof.
}

export interface Yard { suburb: string; address: string }

export interface Stop { key: string; suburb: string; address: string; jobNo: string; jobs: Job[] }

export interface Leg {
  from: string; to: string; label: string;
  km: number | null; peakMins: number | null;
  mins: number | null;  // after the time factor
  plus: number | null;  // paid minutes on this leg
  fromAddress?: string; toAddress?: string;
  fromKey?: string; toKey?: string; // where a new estimate for this leg is saved (street address, or the yard suburb)
  local?: boolean;      // both ends in the same suburb (routes saved by street address)
  guessed?: boolean;    // same-suburb hop with no saved route yet: uses LOCAL_HOP until one is estimated
  check?: boolean;      // this street had no time and none could be worked out: borrowed from another street in the same suburbs
}

/** A hop between two addresses in the same suburb, before it has been estimated. Always well under the free minutes. */
export const LOCAL_HOP = { km: 3, peakMins: 8 };

/** A route that can't be a real drive for a truck in a day's work (e.g. a map lookup that landed in another state):
 *  too far, or faster than 110 km/h on average, or slower than walking pace. Such a route is ignored, so the leg
 *  shows as needing a time and gets worked out again before the claim can be saved. */
export function plausibleRoute(r: { km: number; peakMins: number }, rules: Rules = DEFAULT_RULES): boolean {
  if (!(r.km > 0) || !(r.peakMins > 0)) return false;
  const kmh = r.km / (r.peakMins / 60);
  return r.km <= (rules.maxLegKm || DEFAULT_RULES.maxLegKm) && kmh <= 110 && (r.km < 5 || kmh >= 5);
}

export interface ClaimResult {
  stops: Stop[];
  skipped: Job[];            // rectifications left off
  legs: Leg[];
  missing: Leg[];            // legs with no saved route yet
  paidLegs: number;
  totalMins: number;         // sum of minutes on legs over the free minutes
  allKm: number;             // km of every leg (paid or not), for the report's total line
  allMins: number;           // minutes of every leg (paid or not)
  freeMins: number;
  paidMins: number;
  amountCents: number;
  ticks: string[];           // install, dismantle, platform, guard_rail, void, ground_up
  builders: string[];
  tooManyLegs: boolean;
}

export const norm = (s: string) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Job number for the form: drop the 2-letter product prefix (PF, GR...). PFVK0114300006 -> VK0114300006 */
export const formJobNo = (n: string) =>
  (n || "").trim().replace(/^#/, "").replace(/^[A-Z]{2}(?=[A-Z]{2}\d)/i, "").toUpperCase();

/** Leg time after the factor, rounded half up, in whole-number maths so 70 x 95% = 66.5 -> 67 exactly. */
export const factorMins = (peak: number, pct: number) => Math.floor((peak * pct + 50) / 100);

/** The saved route this leg uses, if TomTom only found one of its addresses roughly (the street or the suburb
 *  centre, because the map didn't know the house number or street yet). These are looked up again each time
 *  they come up, and updated for everyone once the map finds the address more exactly. Nothing else, such as an
 *  approved leg query for a crash or a jam, ever changes a saved time. */
export function approximateRoute(routes: Route[], leg: Pick<Leg, "fromKey" | "toKey">): Route | null {
  if (!leg.fromKey || !leg.toKey) return null;
  const r = findRoute(routes, leg.fromKey, leg.toKey);
  return r && r.source === "tomtom" && (r.accuracy === "street" || r.accuracy === "suburb") ? r : null;
}

const STREET_WORDS: [RegExp, string][] = [
  [/\bdrive\b/g, "dr"], [/\broad\b/g, "rd"], [/\bstreet\b/g, "st"], [/\bcourt\b/g, "ct"], [/\bavenue\b|\bav\b/g, "ave"],
  [/\bcrescent\b/g, "cres"], [/\bplace\b/g, "pl"], [/\bclose\b/g, "cl"], [/\bboulevard\b|\bbvd\b/g, "blvd"],
  [/\bparade\b/g, "pde"], [/\bhighway\b/g, "hwy"], [/\bterrace\b/g, "tce"], [/\blane\b/g, "ln"], [/\bcircuit\b/g, "cct"],
];

/** Compare places loosely: "Lot 7109, 95 Woods Road, Truganina VIC 3029" matches "95 Woods Rd, Truganina" (lot/unit numbers ignored). */
export function placeKey(s: string) {
  let t = (s || "").toLowerCase().replace(/^\s*(lot|unit)\s*[\w-]+\s*,?\s*/, "");
  t = t.replace(/[\s,]*(vic(toria)?)?[\s,]*3\d{3}\s*$/, "").replace(/[\s,]*vic(toria)?\s*$/, "");
  for (const [re, short] of STREET_WORDS) t = t.replace(re, short);
  return norm(t);
}

export function findRoute(routes: Route[], from: string, to: string): Route | null {
  const a = placeKey(from), b = placeKey(to);
  return (
    routes.find(r => placeKey(r.from) === a && placeKey(r.to) === b) ||
    routes.find(r => r.twoWay && placeKey(r.from) === b && placeKey(r.to) === a) ||
    null
  );
}

const inSuburb = (place: string, suburb: string) => { const k = placeKey(place), s = norm(suburb); return !!s && k.endsWith(s); };

/** Last resort: a time saved for another street in the same two suburbs (used only when this street's own time couldn't be worked out). */
export function suburbFallback(routes: Route[], from: string, to: string): Route | null {
  return (
    routes.find(r => inSuburb(r.from, from) && inSuburb(r.to, to)) ||
    routes.find(r => r.twoWay && inSuburb(r.from, to) && inSuburb(r.to, from)) ||
    null
  );
}

export function productTicks(p: string): string[] {
  const s = (p || "").toUpperCase(), t: string[] = [];
  if (/HOP|PLATFORM/.test(s)) t.push("platform");
  if (/FEPS|IGRS|GUARD|RAIL/.test(s)) t.push("guard_rail");
  if (/VOID/.test(s)) t.push("void");
  if (/GROUND/.test(s)) t.push("ground_up");
  return t;
}

export function buildStops(jobs: Job[], rules: Rules) {
  const stops: Stop[] = [], skipped: Job[] = [];
  for (const j of jobs) {
    if (rules.skipRectifications && j.rectification) { skipped.push(j); continue; }
    const key = placeKey(j.address || j.suburb); // "Lot 7109, 95 Woods Rd" and "95 Woods Road" are the same site
    if (!key) continue;
    // Jobs one after another at the same address are one stop. Going back to a site later in the day is a new stop.
    const prev = stops[stops.length - 1];
    const s = prev && prev.key === key ? prev : undefined;
    if (s) s.jobs.push(j);
    else stops.push({ key, suburb: (j.suburb || j.address).trim(), address: j.address || j.suburb, jobNo: formJobNo(j.jobNo), jobs: [j] });
  }
  return { stops, skipped };
}

export function computeClaim(jobs: Job[], yard: Yard, allRoutes: Route[], rules: Rules = DEFAULT_RULES): ClaimResult {
  const routes = allRoutes.filter(r => plausibleRoute(r, rules));
  const { stops, skipped } = buildStops(jobs, rules);
  const legs: Leg[] = [];
  if (stops.length) {
    const ys = (yard.suburb || "").trim();
    const ya = (yard.address || ys).trim();
    const points = [{ suburb: ys, address: ya, yard: true }, ...stops.map(s => ({ suburb: s.suburb, address: s.address, yard: false })), { suburb: ys, address: ya, yard: true }];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const label = (a.yard ? `Yard (${a.suburb})` : a.suburb) + " > " + (b.yard ? `Yard (${b.suburb})` : b.suburb);
      // Same suburb (e.g. two streets in Tarneit): a suburb-to-suburb route makes no sense, so match by street address,
      // and never hold the claim up: use a short local hop until the real one has been estimated.
      const local = norm(a.suburb) === norm(b.suburb);
      // A route saved for these exact addresses wins (the yard end is its suburb). Otherwise a suburb-wide route,
      // but only one a person set (reference list or typed in): an estimate for one street in a big suburb like
      // Truganina can be 10+ km out for another street, so estimates never stand in for a whole suburb.
      const fromKey = a.yard && !local ? a.suburb : a.address, toKey = b.yard && !local ? b.suburb : b.address;
      const found = findRoute(routes, fromKey, toKey)
        ?? (local ? null : findRoute(routes.filter(x => x.source === "reference" || x.source === "saved" || !x.source), a.suburb, b.suburb));
      // Normally a new street is worked out on upload. If that failed, borrow another street's time in the same suburbs
      // so the claim isn't stuck, and flag the leg to be checked.
      const borrowed = found || local ? null : suburbFallback(routes, a.suburb, b.suburb);
      const r = found ?? borrowed ?? (local ? LOCAL_HOP : null);
      const mins = r ? factorMins(r.peakMins, rules.timeFactorPct) : null;
      legs.push({
        from: a.suburb, to: b.suburb, label, fromAddress: a.address, toAddress: b.address, fromKey, toKey,
        km: r ? r.km : null, peakMins: r ? r.peakMins : null,
        mins, plus: mins == null ? null : Math.max(0, mins - rules.freeMinsPerLeg),
        ...(local ? { local: true, guessed: !found } : {}),
        ...(borrowed ? { check: true } : {}),
      });
    }
  }
  const paid = legs.filter(l => (l.plus ?? 0) > 0);
  const totalMins = paid.reduce((s, l) => s + (l.mins ?? 0), 0);
  const freeMins = rules.freeMinsPerLeg * paid.length;
  const paidMins = totalMins - freeMins;
  const ticks = new Set<string>();
  for (const s of stops) for (const j of s.jobs) { ticks.add(j.direction); productTicks(j.product).forEach(t => ticks.add(t)); }
  const builders = [...new Set(stops.flatMap(s => s.jobs.map(j => j.builder.trim())).filter(Boolean))];
  return {
    stops, skipped, legs, missing: legs.filter(l => l.mins == null),
    paidLegs: paid.length, totalMins, freeMins, paidMins,
    allKm: Math.round(legs.reduce((s, l) => s + (l.km ?? 0), 0) * 10) / 10,
    allMins: legs.reduce((s, l) => s + (l.mins ?? 0), 0),
    amountCents: paidMins * rules.centsPerMin,
    ticks: [...ticks], builders,
    tooManyLegs: legs.length > rules.maxLegsPerForm,
  };
}

export const dollars = (cents: number) => "$" + (cents / 100).toFixed(2);

/** A queried leg (e.g. a big traffic jam the saved time didn't know about): how many more paid minutes,
 *  and how much more money, if the office approves extra minutes on top of the leg's claimed minutes.
 *  A leg that was 30 minutes or less only pays the part that goes over the free minutes. */
export function queryExtra(legMins: number, extraMins: number, rules: Rules = DEFAULT_RULES) {
  const base = Math.max(0, Math.round(legMins)), extra = Math.max(0, Math.round(extraMins));
  const before = Math.max(0, base - rules.freeMinsPerLeg);
  const after = Math.max(0, base + extra - rules.freeMinsPerLeg);
  const paidMins = after - before;
  return { newMins: base + extra, paidMins, cents: paidMins * rules.centsPerMin };
}
