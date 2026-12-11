import "server-only";

// Real road distance and traffic time from TomTom (https://docs.tomtom.com/routing-api/).
// Used once per new leg; the answer is saved to the company's route list, so the same leg never costs a second lookup.
// Free tier: 20,000 route lookups a month per API, no credit card.

const KEY = () => process.env.TOMTOM_API_KEY?.trim() || "";
export const hasTomTom = () => !!KEY();

// A loaded scaffold truck: trucks over 4.5 t are limited to 100 km/h in Victoria.
const TRUCK = { vehicleMaxSpeed: "100", vehicleWeight: "8000" };

type Point = { lat: number; lon: number };

async function get(url: string) {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`TomTom ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const norm = (x: string) => (x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const km = (a: Point, b: Point) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
// Rough middle of Victoria, and a circle that covers the whole state, to keep lookups out of other states.
const VIC_CENTRE: Point = { lat: -37.4, lon: 144.9 };
const STREET_TYPES = new Set(["Point Address", "Address Range", "Street", "Cross Street"]);

type Hit = { type?: string; position?: { lat: number; lon: number }; address?: { countrySubdivision?: string; countrySubdivisionCode?: string; municipalitySubdivision?: string; municipality?: string; freeformAddress?: string } };

const inVic = (h: Hit) => {
  const a = h.address ?? {};
  if (!h.position || typeof h.position.lat !== "number") return false;
  const state = norm(a.countrySubdivisionCode || a.countrySubdivision || "");
  return (state === "vic" || state === "victoria") && km(h.position, VIC_CENTRE) <= 450;
};
const sameSuburb = (h: Hit, suburb: string) => {
  const s = norm(suburb), a = h.address ?? {};
  return !s || [a.municipalitySubdivision, a.municipality, a.freeformAddress].some(x => norm(x ?? "").includes(s));
};

/** Is this map result really the street we asked for: in Victoria, a street (not just the suburb's middle),
 *  and in the same suburb? A new estate street the map doesn't know yet can otherwise match a street with
 *  the same name in another state, thousands of km away. */
export function goodHit(h: Hit, suburb: string): boolean {
  return STREET_TYPES.has(h.type ?? "") && inVic(h) && sameSuburb(h, suburb);
}

/** The middle of the suburb itself (for a street so new the map doesn't have it yet). */
export function suburbHit(h: Hit, suburb: string): boolean {
  const a = h.address ?? {};
  return h.type === "Geography" && inVic(h) && !!suburb && norm(a.municipalitySubdivision || a.freeformAddress?.split(",")[0] || "") === norm(suburb);
}

export type Accuracy = "exact" | "street" | "suburb";
export type Place = Point & { accuracy: Accuracy };
const RANK: Record<Accuracy, number> = { exact: 0, street: 1, suburb: 2 };
export const worst = (a: Accuracy, b: Accuracy): Accuracy => (RANK[a] >= RANK[b] ? a : b);
/** True if `now` is a rougher find than `before` (exact house number < street < suburb centre). */
export const lessExact = (now: Accuracy, before: Accuracy | undefined): boolean => RANK[now] > RANK[before ?? "suburb"];

/** Split "Lot 216, 14 Stockwhip Dr, Truganina" into the street line without the lot, the street name without
 *  the number, and the suburb. */
export function splitAddress(address: string) {
  const clean = address.replace(/^lot\s*\w+\s*,?\s*/i, "").trim();
  const parts = clean.split(",").map(x => x.trim()).filter(Boolean);
  const suburb = parts.length > 1 ? parts[parts.length - 1].replace(/\b(VIC|Victoria)\b.*$/i, "").trim() : "";
  const street = parts.length > 1 ? parts.slice(0, -1).join(", ") : clean;
  const name = street.replace(/^(unit|u)?\s*\d+[a-z]?(\s*[-/]\s*\d+[a-z]?)?\s+/i, "").trim();
  return { clean, suburb, street, name, hasNumber: name !== street };
}

async function search(text: string, extra: Record<string, string> = {}): Promise<Hit[]> {
  const qs = new URLSearchParams({ key: KEY(), countrySet: "AU", limit: "5", lat: String(VIC_CENTRE.lat), lon: String(VIC_CENTRE.lon), radius: "450000", ...extra });
  const data = await get(`https://api.tomtom.com/search/2/geocode/${encodeURIComponent(text + ", VIC, Australia")}.json?${qs}`);
  return (data?.results ?? []) as Hit[];
}

/** Street address in Victoria to a map point, always in Victoria and in the right suburb. Steps down when the map
 *  doesn't know the address yet (new estates): exact street number, then the street, then the suburb's centre.
 *  Null only if not even the suburb can be found. */
export async function geocode(address: string): Promise<Place | null> {
  const { clean, suburb, name, hasNumber } = splitAddress(address);
  const at = (h: Hit, accuracy: Accuracy): Place => ({ lat: h.position!.lat, lon: h.position!.lon, accuracy });
  // 1. The exact address (or the street, if that's all the map has).
  const first = await search(clean);
  const exact = first.find(h => goodHit(h, suburb) && (!hasNumber || h.type === "Point Address" || h.type === "Address Range"));
  if (exact) return at(exact, "exact");
  const street1 = first.find(h => goodHit(h, suburb));
  if (street1) return at(street1, "street");
  // 2. The street without its number.
  if (hasNumber && suburb) {
    const st = (await search(`${name}, ${suburb}`)).find(h => goodHit(h, suburb));
    if (st) return at(st, "street");
  }
  // 3. The middle of the suburb.
  if (suburb) {
    const sub = (await search(suburb, { entityTypeSet: "MunicipalitySubdivision" })).find(h => suburbHit(h, suburb));
    if (sub) return at(sub, "suburb");
  }
  console.warn("tomtom: no match for", clean, first.slice(0, 2).map(h => h.address?.freeformAddress));
  return null;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** The weekday of a work date like "2026-12-08" ("Tue"), or Tuesday if there's no date. */
export const weekdayOf = (date?: string) => /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? DAYS[new Date(date + "T00:00:00Z").getUTCDay()] : "Tue";

/** The next `day` (Tuesday unless given) at hh:mm Melbourne time, as an ISO time with Melbourne's UTC offset.
 *  TomTom then uses its usual traffic for that weekday and time. (TomTom can't look up a day that has gone.) */
export function nextWeekdayAt(hhmm: string, now = new Date(), day = "Tue"): string {
  const [h, m] = (/^\d{1,2}:\d{2}$/.test(hhmm) ? hhmm : "08:00").split(":").map(Number);
  const mel = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })
    .formatToParts(d).reduce<Record<string, string>>((o, p) => ({ ...o, [p.type]: p.value }), {});
  // Start tomorrow (Melbourne), walk forward to that weekday.
  const want = DAYS.includes(day) ? day : "Tue";
  let d = new Date(now.getTime() + 864e5);
  for (let i = 0; i < 8 && mel(d).weekday !== want; i++) d = new Date(d.getTime() + 864e5);
  const p = mel(d);
  // Melbourne's offset at that time of day (+10:00, or +11:00 in daylight saving).
  const pad = (n: number) => String(n).padStart(2, "0");
  const probe = new Date(`${p.year}-${p.month}-${p.day}T${pad(h)}:${pad(m)}:00+10:00`);
  const off = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", timeZoneName: "longOffset" })
    .formatToParts(probe).find(x => x.type === "timeZoneName")?.value.replace("GMT", "") || "+10:00";
  return `${p.year}-${p.month}-${p.day}T${pad(h)}:${pad(m)}:00${off}`;
}

/** Fastest truck route between two points with TomTom's usual traffic at that time. */
export async function routeBetween(a: Point, b: Point, departAt: string): Promise<{ km: number; mins: number } | null> {
  const qs = new URLSearchParams({ key: KEY(), traffic: "true", travelMode: "car", routeType: "fastest", departAt, ...TRUCK });
  const data = await get(`https://api.tomtom.com/routing/1/calculateRoute/${a.lat},${a.lon}:${b.lat},${b.lon}/json?${qs}`);
  const s = data?.routes?.[0]?.summary;
  if (!s || !(s.lengthInMeters > 0)) return null;
  return { km: Math.max(1, Math.round(s.lengthInMeters / 1000)), mins: Math.max(1, Math.round(s.travelTimeInSeconds / 60)) };
}

/** km and traffic minutes for each leg (null where TomTom couldn't find a place or a route), with how exact the
 *  addresses were. The yard is a fixed, known place, so only the job ends count towards "how exact". */
export async function tomtomLegs(
  legs: { fromAddress: string; toAddress: string; fromYard?: boolean; toYard?: boolean }[],
  trafficTime: string,
  day = "Tue",
): Promise<({ km: number; peakMins: number; accuracy: Accuracy } | null)[]> {
  const departAt = nextWeekdayAt(trafficTime, new Date(), day);
  const points = new Map<string, Promise<Place | null>>();
  const pt = (a: string) => {
    if (!points.has(a)) points.set(a, geocode(a).catch(e => { console.error("tomtom geocode failed", e); return null; }));
    return points.get(a)!;
  };
  return Promise.all(legs.map(async l => {
    const [a, b] = await Promise.all([pt(l.fromAddress), pt(l.toAddress)]);
    if (!a || !b) return null;
    const r = await routeBetween(a, b, departAt).catch(e => { console.error("tomtom route failed", e); return null; });
    // A road route can wind, but not to 3x the straight line (plus a bit for short hops).
    if (!r || r.km > km(a, b) * 3 + 10) return null;
    const accuracy = worst(l.fromYard ? "exact" : a.accuracy, l.toYard ? "exact" : b.accuracy);
    return { km: r.km, peakMins: r.mins, accuracy };
  }));
}
