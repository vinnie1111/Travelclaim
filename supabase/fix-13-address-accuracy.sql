-- Run once in Supabase > SQL Editor (for new estate streets that aren't on the map yet).
-- routes.accuracy = how exactly TomTom found the job address: 'exact' (house number), 'street' or 'suburb' (centre).
-- routes.source can now be 'approved': the office checked a street/suburb-centre leg and confirmed it for everyone.
alter table public.routes add column if not exists accuracy text not null default 'exact';
alter table public.routes drop constraint if exists routes_accuracy_check;
alter table public.routes add constraint routes_accuracy_check check (accuracy in ('exact', 'street', 'suburb'));
alter table public.routes drop constraint if exists routes_source_check;
alter table public.routes add constraint routes_source_check check (source in ('reference', 'saved', 'approved', 'tomtom', 'estimated'));
