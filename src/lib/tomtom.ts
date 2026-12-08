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

/** Street address (or suburb) in Victoria to a map point. */
export async function geocode(address: string): Promise<Point | null> {
  const q = encodeURIComponent(`${address.replace(/^lot\s*\w+\s*,?\s*/i, "")}, VIC, Australia`);
  const data = await get(`https://api.tomtom.com/search/2/geocode/${q}.json?key=${KEY()}&countrySet=AU&limit=1`);
  const p = data?.results?.[0]?.position;
  return p && typeof p.lat === "number" ? { lat: p.lat, lon: p.lon } : null;
}

/** The next normal weekday (Tuesday) at hh:mm Melbourne time, as an ISO time with Melbourne's UTC offset.
 *  TomTom then uses its usual traffic for that weekday and time. */
export function nextWeekdayAt(hhmm: string, now = new Date()): string {
  const [h, m] = (/^\d{1,2}:\d{2}$/.test(hhmm) ? hhmm : "08:00").split(":").map(Number);
  const mel = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })
    .formatToParts(d).reduce<Record<string, string>>((o, p) => ({ ...o, [p.type]: p.value }), {});
  // Start tomorrow (Melbourne), walk forward to a Tuesday.
  let d = new Date(now.getTime() + 864e5);
  for (let i = 0; i < 8 && mel(d).weekday !== "Tue"; i++) d = new Date(d.getTime() + 864e5);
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

/** km and traffic minutes for each leg (null where TomTom couldn't find an address or a route). */
export async function tomtomLegs(
  legs: { fromAddress: string; toAddress: string }[],
  trafficTime: string,
): Promise<({ km: number; peakMins: number } | null)[]> {
  const departAt = nextWeekdayAt(trafficTime);
  const points = new Map<string, Promise<Point | null>>();
  const pt = (a: string) => {
    if (!points.has(a)) points.set(a, geocode(a).catch(() => null));
    return points.get(a)!;
  };
  return Promise.all(legs.map(async l => {
    const [a, b] = await Promise.all([pt(l.fromAddress), pt(l.toAddress)]);
    if (!a || !b) return null;
    const r = await routeBetween(a, b, departAt).catch(e => { console.error("tomtom route failed", e); return null; });
    return r ? { km: r.km, peakMins: r.mins } : null;
  }));
}
