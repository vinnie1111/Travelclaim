-- Run once in Supabase > SQL Editor (Truganina fix, 8 Dec 2026).
-- Big suburbs like Truganina can't share one drive time: the Woods Rd site and the Stockwhip Dr site
-- are 12 km apart. The app now only uses a route estimate for the exact street address it was made for.

-- 1. The two old "Truganina" routes were really for 95 Woods Rd (3 Dec claim): tie them to that address.
update public.routes set to_place = '95 Woods Rd, Truganina'
  where lower(from_place) = 'newcomb' and lower(to_place) = 'truganina';
update public.routes set from_place = '95 Woods Rd, Truganina'
  where lower(from_place) = 'truganina' and lower(to_place) = 'newcomb';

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
--    any leg that needs one gets a fresh estimate for its street address on the next upload.
delete from public.routes
  where source = 'estimated' and from_place !~ '[0-9]' and to_place !~ '[0-9]';
