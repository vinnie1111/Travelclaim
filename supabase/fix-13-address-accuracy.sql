-- Run once in Supabase > SQL Editor (for new estate streets that aren't on the map yet).
-- routes.accuracy = how exactly TomTom found the job address: 'exact' (house number), 'street' or 'suburb' (centre).
alter table public.routes add column if not exists accuracy text not null default 'exact';
alter table public.routes drop constraint if exists routes_accuracy_check;
alter table public.routes add constraint routes_accuracy_check check (accuracy in ('exact', 'street', 'suburb'));
