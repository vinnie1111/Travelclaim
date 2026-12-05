import type { Route } from "./engine";

// Star's starting route list (peak-traffic estimates, BEFORE the 95%), from claims already accepted.
// The same list is loaded into Supabase by supabase/schema.sql; this copy is used by the tests.
export const STAR_ROUTES: Route[] = [
  { from: "Newcomb", to: "Tarneit", km: 63, peakMins: 70, twoWay: true },
  { from: "Newcomb", to: "Werribee", km: 55, peakMins: 62, twoWay: true },
  { from: "Tarneit", to: "Deanside", km: 21, peakMins: 36, twoWay: false },
  { from: "Deanside", to: "Werribee", km: 33, peakMins: 48, twoWay: false },
  { from: "Werribee", to: "Tarneit", km: 13, peakMins: 27, twoWay: false },
  { from: "Deanside", to: "Weir Views", km: 18, peakMins: 28, twoWay: false },
  { from: "Weir Views", to: "Newcomb", km: 67, peakMins: 78, twoWay: false },
  { from: "Deanside", to: "Newcomb", km: 83, peakMins: 85, twoWay: false },
  { from: "Newcomb", to: "Balwyn North", km: 91, peakMins: 115, twoWay: false },
  { from: "Balwyn North", to: "Ringwood", km: 16, peakMins: 28, twoWay: false },
  { from: "Ringwood", to: "Newcomb", km: 107, peakMins: 130, twoWay: false },
  { from: "Newcomb", to: "Truganina", km: 60, peakMins: 67, twoWay: false },
  { from: "Truganina", to: "Newcomb", km: 63, peakMins: 70, twoWay: false },
  { from: "Werribee", to: "Manor Lakes", km: 9, peakMins: 18, twoWay: false },
  { from: "Manor Lakes", to: "Fraser Rise", km: 40, peakMins: 52, twoWay: false },
  { from: "Fraser Rise", to: "Newcomb", km: 85, peakMins: 95, twoWay: false },
];
