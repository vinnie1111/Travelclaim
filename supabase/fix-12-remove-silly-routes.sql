-- Run once in Supabase > SQL Editor.
-- Removes looked-up routes that can't be a real drive (e.g. the 3,711 km Stockwhip Dr leg from 8 Dec 2026):
-- longer than 300 km, or faster than 110 km/h on average. The app ignores these anyway; this just tidies the list.
-- Agreed (reference) and hand-added (saved) routes are never touched.
delete from public.routes
where source in ('tomtom', 'estimated')
  and (km > 300 or km::numeric / (peak_mins / 60.0) > 110);
