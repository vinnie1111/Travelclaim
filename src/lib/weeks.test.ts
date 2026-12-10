import { describe, expect, it } from "vitest";
import { addDays, pickWeek, todayMelbourne, weekDays, weekLabel, weekStart } from "./weeks";

describe("office weeks", () => {
  it("starts every week on Monday", () => {
    expect(weekStart("2026-11-30")).toBe("2026-11-30"); // Monday
    expect(weekStart("2026-12-03")).toBe("2026-11-30"); // Thursday
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
  });
  it("crosses months and years", () => {
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(weekDays("2026-12-28")[6]).toBe("2027-01-03");
  });
  it("uses Melbourne's date, not UTC", () => {
    // 2 PM UTC on Sunday 6 Dec is already 1 AM Monday 7 Dec in Melbourne (daylight saving).
    const now = new Date("2026-12-06T14:00:00Z");
    expect(todayMelbourne(now)).toBe("2026-12-07");
    expect(pickWeek(undefined, now)).toBe("2026-12-07");
  });
  it("ignores a broken week in the address bar", () => {
    const now = new Date("2026-12-10T02:00:00Z");
    expect(pickWeek("nonsense", now)).toBe("2026-12-07");
    expect(pickWeek("2026-12-02", now)).toBe("2026-11-30");
  });
  it("labels the week", () => {
    const now = new Date("2026-12-10T02:00:00Z");
    expect(weekLabel("2026-11-30", now)).toBe("30 Nov – 6 Dec");
    expect(weekLabel("2026-12-28", now)).toBe("28 Dec – 3 Jan 2027");
  });
});
