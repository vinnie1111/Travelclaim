-- Run once in Supabase > SQL Editor (Truganina fix, 8 Dec 2026).
-- Big suburbs can't share one drive time: the Woods Rd and Stockwhip Dr sites in Truganina are 12 km apart.
-- The app now uses a worked-out time only for the street address it was worked out for.
-- Vinnie's own reference times (Newcomb <> Tarneit, Newcomb <> Werribee, Tarneit > Deanside, Deanside > Werribee)
-- still cover the whole suburb and are not touched.

-- 1. Starting routes that came from one past claim: tie each to that claim's street address.
update public.routes set from_place = '2 Craigavon Dr, Werribee', to_place = '3 Tista Cl, Tarneit' where source = 'reference' and lower(from_place) = 'werribee' and lower(to_place) = 'tarneit';
update public.routes set from_place = '2 Montestella St, Deanside', to_place = '3 Rivervista Rd, Weir Views' where source = 'reference' and lower(from_place) = 'deanside' and lower(to_place) = 'weir views';
update public.routes set from_place = '3 Rivervista Rd, Weir Views', to_place = 'Newcomb' where source = 'reference' and lower(from_place) = 'weir views' and lower(to_place) = 'newcomb';
update public.routes set from_place = '2 Montestella St, Deanside', to_place = 'Newcomb' where source = 'reference' and lower(from_place) = 'deanside' and lower(to_place) = 'newcomb';
update public.routes set from_place = 'Newcomb', to_place = '26 Tower Rd, Balwyn North' where source = 'reference' and lower(from_place) = 'newcomb' and lower(to_place) = 'balwyn north';
update public.routes set from_place = '26 Tower Rd, Balwyn North', to_place = '8 Junction St, Ringwood' where source = 'reference' and lower(from_place) = 'balwyn north' and lower(to_place) = 'ringwood';
update public.routes set from_place = '8 Junction St, Ringwood', to_place = 'Newcomb' where source = 'reference' and lower(from_place) = 'ringwood' and lower(to_place) = 'newcomb';
update public.routes set from_place = 'Newcomb', to_place = '95 Woods Rd, Truganina' where source = 'reference' and lower(from_place) = 'newcomb' and lower(to_place) = 'truganina';
update public.routes set from_place = '95 Woods Rd, Truganina', to_place = 'Newcomb' where source = 'reference' and lower(from_place) = 'truganina' and lower(to_place) = 'newcomb';
update public.routes set from_place = '2 Craigavon Dr, Werribee', to_place = '20 Sapium View, Manor Lakes' where source = 'reference' and lower(from_place) = 'werribee' and lower(to_place) = 'manor lakes';
update public.routes set from_place = '20 Sapium View, Manor Lakes', to_place = '9 Peatland Rd, Fraser Rise' where source = 'reference' and lower(from_place) = 'manor lakes' and lower(to_place) = 'fraser rise';
update public.routes set from_place = '9 Peatland Rd, Fraser Rise', to_place = 'Newcomb' where source = 'reference' and lower(from_place) = 'fraser rise' and lower(to_place) = 'newcomb';

-- 2. Add the 8 Dec legs (same peak times as the hand-filled 8 Dec claim).
insert into public.routes (company_id, from_place, to_place, km, peak_mins, two_way, source)
select c.id, r.f, r.t, r.km, r.m, false, 'reference'
from public.companies c, (values
  ('2 Torenia Dr, Tarneit', '14 Stockwhip Dr, Truganina', 12, 22),
  ('14 Stockwhip Dr, Truganina', 'Newcomb', 75, 78)
) as r(f, t, km, m)
where c.slug = 'star'
on conflict do nothing;

-- 3. Remove old suburb-to-suburb estimates (e.g. "Tarneit > Truganina 15 km"). The app no longer uses them;
--    a leg that needs one gets a fresh estimate for its street address on the next upload.
delete from public.routes
  where source = 'estimated' and from_place !~ '[0-9]' and to_place !~ '[0-9]';

-- 4. Check: this should list only street-address routes plus Vinnie's 4 suburb-wide ones.
select from_place, to_place, km, peak_mins, source from public.routes order by source, from_place;
