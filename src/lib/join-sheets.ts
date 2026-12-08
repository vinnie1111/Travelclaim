import type { Job } from "./engine";

/** One work day, built from one or more screenshots with the same date. */
export type Day = { id: number; date: string; jobs: Job[]; shot: string | null; existing: number; shots: number; savedId?: string;
  /** Which saved claim for this date the upload replaces: an id, "" = save as a second claim, unset = the page's default. */
  replace?: string; replaced?: boolean };
/** A screenshot with no date on it (e.g. the bottom half of a long run sheet), waiting to be joined to a day. */
export type Loose = { id: number; jobs: Job[]; shots: number };
export type Batch = { days: Day[]; loose: Loose[] };

const jobKey = (j: Job) =>
  j.jobNo.trim() ? j.jobNo.trim().toLowerCase() : j.row ? `#${j.row}` : `${j.address}`.toLowerCase();

/**
 * Two screenshots of the same day usually overlap. Keep each job once (by job number),
 * then put the jobs in run sheet row order (#1, #2...) so it doesn't matter which screenshot was picked first.
 */
export function mergeJobs(a: Job[], b: Job[]): Job[] {
  const seen = new Set(a.map(jobKey));
  const all = [...a, ...b.filter(j => !seen.has(jobKey(j)))];
  return all.every(j => (j.row ?? 0) > 0) ? all.map((j, i) => ({ j, i })).sort((x, y) => x.j.row! - y.j.row! || x.i - y.i).map(x => x.j) : all;
}

const shares = (a: Job[], b: Job[]) => {
  const nos = new Set(a.map(j => j.jobNo.trim().toLowerCase()).filter(Boolean));
  return b.some(j => nos.has(j.jobNo.trim().toLowerCase()));
};

/** Which open day an undated screenshot belongs to: the one sharing a job number, or the only open day if `onlyDay`. */
function home(days: Day[], l: Loose, onlyDay: boolean): Day | undefined {
  const open = days.filter(d => !d.savedId);
  return open.find(d => shares(d.jobs, l.jobs)) ?? (onlyDay && open.length === 1 ? open[0] : undefined);
}

export function joinTo(b: Batch, looseId: number, dayId: number): Batch {
  const l = b.loose.find(x => x.id === looseId);
  if (!l) return b;
  return {
    days: b.days.map(d => (d.id === dayId ? { ...d, jobs: mergeJobs(d.jobs, l.jobs), shots: d.shots + l.shots } : d)),
    loose: b.loose.filter(x => x !== l),
  };
}

/**
 * Join waiting undated screenshots to their day. During a batch only overlapping job numbers count
 * (more days may still be coming); at the end (`final`), a screenshot with no overlap goes to the only open day.
 * Anything left is shown with a "Which day is this?" question.
 */
export function settle(b: Batch, final = false): Batch {
  let out = b;
  for (const l of b.loose) {
    const d = home(out.days, l, final);
    if (d) out = joinTo(out, l.id, d.id);
  }
  // Two undated screenshots that overlap each other (e.g. middle and bottom of a very long list) are joined too.
  const loose: Loose[] = [];
  for (const l of out.loose) {
    const m = loose.find(x => shares(x.jobs, l.jobs));
    if (m) Object.assign(m, { jobs: mergeJobs(m.jobs, l.jobs), shots: m.shots + l.shots });
    else loose.push({ ...l });
  }
  if (loose.length !== out.loose.length) return settle({ days: out.days, loose }, final);
  return out;
}

/** Add one read screenshot to the batch: same date joins that day, no date waits to be joined. */
export function addSheet(b: Batch, sheet: { date: string; jobs: Job[] }, id: number, shot: string | null, existing: number): Batch {
  if (!sheet.date) return settle({ ...b, loose: [...b.loose, { id, jobs: sheet.jobs, shots: 1 }] });
  const same = b.days.find(d => d.date === sheet.date && !d.savedId);
  const days = same
    ? b.days.map(d => (d === same ? { ...d, jobs: mergeJobs(d.jobs, sheet.jobs), shots: d.shots + 1 } : d))
    : [...b.days, { id, date: sheet.date, jobs: sheet.jobs, shot, existing, shots: 1 }].sort((x, y) => x.date.localeCompare(y.date));
  return settle({ ...b, days });
}
