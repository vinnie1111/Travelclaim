// Work weeks for the office screen: Monday to Sunday, in Melbourne time. Dates are plain "YYYY-MM-DD" strings.

const toIso = (d: Date) => d.toISOString().slice(0, 10);
const fromIso = (iso: string) => new Date(iso + "T00:00:00Z");

/** Today's date in Melbourne, e.g. "2026-12-10". */
export const todayMelbourne = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });

/** The Monday on or before this date. */
export function weekStart(iso: string) {
  const d = fromIso(iso);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return toIso(d);
}

/** A date `n` days later (or earlier, when n is negative). */
export function addDays(iso: string, n: number) {
  const d = fromIso(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}

/** The 7 dates of the week that starts on this Monday. */
export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

/** A week= value from the address bar, made safe: any date becomes its Monday; anything else = this week. */
export function pickWeek(value: string | undefined, now = new Date()) {
  return weekStart(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(fromIso(value).getTime()) ? value : todayMelbourne(now));
}

/** "30 Nov – 6 Dec" (the year only when the week isn't in this year). */
export function weekLabel(monday: string, now = new Date()) {
  const sunday = addDays(monday, 6);
  const year = todayMelbourne(now).slice(0, 4);
  const f = (iso: string, withYear: boolean) =>
    fromIso(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC", ...(withYear ? { year: "numeric" } : {}) });
  return `${f(monday, false)} – ${f(sunday, sunday.slice(0, 4) !== year)}`;
}
