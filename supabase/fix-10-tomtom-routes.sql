-- fix-10: let routes be labelled "tomtom" (real road km + TomTom traffic time) as well as "estimated".
-- Safe to run more than once. Until it is run, TomTom legs are still saved, just labelled "estimated".
alter table public.routes drop constraint if exists routes_source_check;
alter table public.routes add constraint routes_source_check check (source in ('reference', 'saved', 'tomtom', 'estimated'));

drop policy if exists "add estimated routes" on public.routes;
create policy "add estimated routes" on public.routes for insert
  with check (company_id = public.my_company() and (source in ('estimated', 'tomtom') or public.is_admin()));
