-- Fix 1 (5 Dec 2026): run this once in Supabase > SQL Editor if the site shows
-- "Your login isn't linked to a company yet". It links every existing login to Star
-- (the first login becomes the admin) and adds a safety net so it can't happen again.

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

insert into public.profiles (id, company_id, role)
select u.id, (select id from public.companies order by created_at limit 1),
       case when row_number() over (order by u.created_at) = 1
             and not exists (select 1 from public.profiles) then 'admin' else 'contractor' end
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);
