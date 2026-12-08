import type { Route } from "./engine";

// Star's starting route list (peak-traffic estimates, BEFORE the 95%), from claims already accepted.
// The same list is loaded into Supabase by supabase/schema.sql; this copy is used by the tests.
export const STAR_ROUTES: Route[] = [
  // Vinnie's own reference times: these cover any street in the suburb.
  { from: "Newcomb", to: "Tarneit", km: 63, peakMins: 70, twoWay: true },
  { from: "Newcomb", to: "Werribee", km: 55, peakMins: 62, twoWay: true },
  { from: "Tarneit", to: "Deanside", km: 21, peakMins: 36, twoWay: false },
  { from: "Deanside", to: "Werribee", km: 33, peakMins: 48, twoWay: false },
  // Worked out for one site on a past claim: these only apply to that street address ("Newcomb" = the yard).
  { from: "2 Craigavon Dr, Werribee", to: "3 Tista Cl, Tarneit", km: 13, peakMins: 27, twoWay: false },
  { from: "2 Montestella St, Deanside", to: "3 Rivervista Rd, Weir Views", km: 18, peakMins: 28, twoWay: false },
  { from: "3 Rivervista Rd, Weir Views", to: "Newcomb", km: 67, peakMins: 78, twoWay: false },
  { from: "2 Montestella St, Deanside", to: "Newcomb", km: 83, peakMins: 85, twoWay: false },
  { from: "Newcomb", to: "26 Tower Rd, Balwyn North", km: 91, peakMins: 115, twoWay: false },
  { from: "26 Tower Rd, Balwyn North", to: "8 Junction St, Ringwood", km: 16, peakMins: 28, twoWay: false },
  { from: "8 Junction St, Ringwood", to: "Newcomb", km: 107, peakMins: 130, twoWay: false },
  { from: "Newcomb", to: "95 Woods Rd, Truganina", km: 60, peakMins: 67, twoWay: false },
  { from: "95 Woods Rd, Truganina", to: "Newcomb", km: 63, peakMins: 70, twoWay: false },
  { from: "2 Craigavon Dr, Werribee", to: "20 Sapium View, Manor Lakes", km: 9, peakMins: 18, twoWay: false },
  { from: "20 Sapium View, Manor Lakes", to: "9 Peatland Rd, Fraser Rise", km: 40, peakMins: 52, twoWay: false },
  { from: "9 Peatland Rd, Fraser Rise", to: "Newcomb", km: 85, peakMins: 95, twoWay: false },
  { from: "2 Torenia Dr, Tarneit", to: "14 Stockwhip Dr, Truganina", km: 12, peakMins: 22, twoWay: false },
  { from: "14 Stockwhip Dr, Truganina", to: "Newcomb", km: 75, peakMins: 78, twoWay: false },
];
