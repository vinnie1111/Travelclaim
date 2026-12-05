-- Fix 2 (5 Dec 2026): run this once in Supabase > SQL Editor if the site says
-- "The database isn't set up yet" even though the tables exist.
-- Newer Supabase projects no longer let signed-in users reach new tables automatically,
-- so this gives logged-in users access. Row level security still limits each person to their own data.

grant usage on schema public to authenticated;
grant select, update on public.companies to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.routes to authenticated;
grant select, insert, delete on public.claims to authenticated;
grant execute on function public.my_company(), public.is_admin() to authenticated;

-- Safety net from fix 1, in case it wasn't run: links a login added before setup to Star.
create or replace function public.ensure_profile() returns void
language plpgsql security definer set search_path = public as
$$
declare c uuid;
begin
  if auth.uid() is null or exists (select 1 from public.profiles where id = auth.uid()) then return; end if;
  select id into c from public.companies order by created_at limit 1;
  if c is null then return; end if;
  insert into public.profiles (id, company_id, role)
  values (auth.uid(), c, case when exists (select 1 from public.profiles where company_id = c) then 'contractor' else 'admin' end);
end
$$;
grant execute on function public.ensure_profile() to authenticated;
