import { describe, expect, it } from "vitest";
import type { Job } from "./engine";
import { addSheet, settle, type Batch } from "./join-sheets";

const job = (row: number, jobNo: string, address: string, product = "HOP", direction: "install" | "dismantle" = "install"): Job =>
  ({ row, jobNo, builder: "Carlisle Homes", address, suburb: address.split(", ").pop()!, product, direction, rectification: false });
const tower = "Lot 2, 76 Tower Rd, Werribee", owen = "Lot 10138, 3 Owenstown Cres, Werribee", van = "Lot 915, 31 Vancleve St, Tarneit";

// Vinnie's Wed 9 Sep 2026 run sheet: top screenshot has the date and rows 1-5, bottom has no date and rows 2-7.
const top = { date: "2026-09-09", jobs: [
  job(1, "PFVK0093300011", tower), job(2, "GRVK0093300002", tower, "IGRS"), job(3, "GRVK0093300001", tower, "FEPS", "dismantle"),
  job(4, "PFVK0089300008", owen, "HOP", "dismantle"), job(5, "PFVK0093400006", van) ] };
const bottom = { date: "", jobs: [
  job(2, "GRVK0093300002", tower, "IGRS"), job(3, "GRVK0093300001", tower, "FEPS", "dismantle"), job(4, "PFVK0089300008", owen, "HOP", "dismantle"),
  job(5, "PFVK0093400006", van), job(6, "GRVK0093400002", van, "IGRS"), job(7, "GRVK0093400001", van, "FEPS", "dismantle") ] };
const empty: Batch = { days: [], loose: [] };
const rows = (b: Batch) => b.days[0].jobs.map(j => j.row);

describe("undated screenshots", () => {
  it("joins the bottom half to the dated top half, overlap counted once, in row order", () => {
    const b = settle(addSheet(addSheet(empty, top, 1, "a.png", 0), bottom, 2, null, 0), true);
    expect(b.loose).toHaveLength(0);
    expect(b.days).toHaveLength(1);
    expect(b.days[0].date).toBe("2026-09-09");
    expect(b.days[0].shots).toBe(2);
    expect(rows(b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("works when the bottom half is picked first", () => {
    const b = settle(addSheet(addSheet(empty, bottom, 1, null, 0), top, 2, "a.png", 0), true);
    expect(b.loose).toHaveLength(0);
    expect(rows(b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(b.days[0].shot).toBe("a.png");
  });
  it("finds the right day among several by job number", () => {
    const other = { date: "2026-09-10", jobs: [job(1, "PFVK0099900001", "1 Main St, Geelong")] };
    let b = addSheet(addSheet(empty, other, 1, null, 0), bottom, 2, null, 0);
    b = settle(addSheet(b, top, 3, null, 0), true);
    expect(b.loose).toHaveLength(0);
    expect(b.days.find(d => d.date === "2026-09-09")!.jobs).toHaveLength(7);
    expect(b.days.find(d => d.date === "2026-09-10")!.jobs).toHaveLength(1);
  });
  it("no overlap and one day: joins that day; several days: asks", () => {
    const tail = { date: "", jobs: [job(6, "GRVK0093400002", van, "IGRS")] };
    expect(settle(addSheet(addSheet(empty, top, 1, null, 0), tail, 2, null, 0), true).days[0].jobs).toHaveLength(6);
    const other = { date: "2026-09-10", jobs: [job(1, "PFVK0099900001", "1 Main St, Geelong")] };
    const b = settle(addSheet(addSheet(addSheet(empty, top, 1, null, 0), other, 2, null, 0), tail, 3, null, 0), true);
    expect(b.loose).toHaveLength(1);
  });
});
