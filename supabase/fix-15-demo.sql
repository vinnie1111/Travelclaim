-- fix-15: the "Try the demo" sandbox (travelclaimapp.com/try). Run once in Supabase > SQL Editor. Safe to run again.
--
-- Each visitor who taps "Open the demo" gets their OWN made-up company (marked is_demo), with an office login and
-- four made-up contractors. Row level security already keeps every company apart, so a demo visitor can never see a
-- real company's people, routes or claims, and real users never see demo data. Demo companies delete themselves
-- after 24 hours (and straight away when the visitor taps "Leave demo").

-- 1. Mark demo companies.
alter table public.companies add column if not exists is_demo boolean not null default false;
create index if not exists companies_demo on public.companies (created_at) where is_demo;

-- 2. New logins made by the demo go straight into their demo company (never into a real one, not even for a moment).
--    Only ever a demo company (is_demo): a login can never be filed into a real company this way.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as
$$
declare c uuid; demo uuid;
begin
  begin demo := nullif(coalesce(new.raw_app_meta_data->>'demo_company', new.raw_user_meta_data->>'demo_company'), '')::uuid;
  exception when others then demo := null; end;
  if demo is not null then
    if not exists (select 1 from public.companies where id = demo and is_demo) then
      raise exception 'not a demo company';
    end if;
    insert into public.profiles (id, company_id, role, terms_accepted_at, terms_version)
    values (new.id, demo, case when coalesce(new.raw_app_meta_data->>'demo_role', new.raw_user_meta_data->>'demo_role') = 'admin' then 'admin' else 'contractor' end, now(), 'demo');
    return new;
  end if;
  select id into c from public.companies where not is_demo order by created_at limit 1;
  insert into public.profiles (id, company_id, role)
  values (new.id, c, case when exists (select 1 from public.profiles where company_id = c) then 'contractor' else 'admin' end);
  return new;
end
$$;

-- Same safety net as before, but never files anyone into a demo company.
create or replace function public.ensure_profile() returns void
language plpgsql security definer set search_path = public as
$$
declare c uuid;
begin
  if auth.uid() is null or exists (select 1 from public.profiles where id = auth.uid()) then return; end if;
  select id into c from public.companies where not is_demo order by created_at limit 1;
  if c is null then return; end if;
  insert into public.profiles (id, company_id, role)
  values (auth.uid(), c, case when exists (select 1 from public.profiles where company_id = c) then 'contractor' else 'admin' end);
end
$$;

-- 3. The server (secret key) builds and removes the demo companies. Signed-in users get no new access.
grant select, insert, update, delete on public.companies to service_role;
grant select, insert, update, delete on public.profiles to service_role;
grant select, insert, update, delete on public.routes to service_role;
grant select, insert, update, delete on public.claims to service_role;
grant all on public.leg_queries to service_role;

-- 4. Check: should say is_demo = false for your real company.
select name, is_demo from public.companies order by created_at;
