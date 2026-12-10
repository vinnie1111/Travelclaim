-- TravelClaim database. Paste this whole file into Supabase > SQL Editor > New query > Run.
-- Safe to run once on a new project. Every table belongs to a company (multi-company from day one).

-- ---------------------------------------------------------------- tables
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  rules jsonb not null,             -- see DEFAULT_RULES in src/lib/engine.ts
  join_code text unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12), -- shared join link /join/<code>
  claims_email text,                -- where Send emails claims (admin sets it on Team)
  is_demo boolean not null default false, -- a "Try the demo" sandbox company (see fix-15-demo.sql)
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  company_id uuid not null references public.companies,
  role text not null default 'contractor' check (role in ('contractor', 'admin')),
  status text not null default 'active' check (status in ('active', 'pending')), -- pending = joined by link, not approved yet
  full_name text not null default '',
  form_name text not null default '',          -- name written on the form, e.g. Vinnie
  contractor_company text not null default '', -- e.g. KANDV87
  sales_manager text not null default '',      -- e.g. M. Turner
  yard_address text not null default '',
  yard_suburb text not null default '',        -- e.g. Newcomb (used to match routes)
  signature_path text,                         -- in the "signatures" bucket
  terms_accepted_at timestamptz,                -- when they ticked "I agree" (join link or invite)
  terms_version text,                          -- which version of the Terms/Privacy they agreed to
  send_to text,                                -- their own "send claims to" email, if not the company's
  updated_at timestamptz not null default now()
);

create table public.routes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies on delete cascade,
  from_place text not null,
  to_place text not null,
  km int not null check (km > 0),
  peak_mins int not null check (peak_mins > 0),  -- peak-traffic minutes BEFORE the time factor
  two_way boolean not null default false,
  source text not null default 'saved' check (source in ('reference', 'saved', 'tomtom', 'estimated')),
  accuracy text not null default 'exact' check (accuracy in ('exact', 'street', 'suburb')),  -- TomTom: house number, street, or suburb centre
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create unique index routes_pair on public.routes (company_id, lower(from_place), lower(to_place));

create table public.claims (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  user_id uuid not null references auth.users on delete cascade,
  work_date date not null,
  run_sheet_no text not null default '',
  jobs jsonb not null,            -- what was read from the run sheet
  result jsonb not null,          -- legs, totals and ticks from the engine
  rules jsonb not null,           -- the rules used, frozen at the time of the claim
  amount_cents int not null,
  screenshot_path text,           -- no longer used: run sheet screenshots are read, then dropped (never stored)
  pdf_path text,                  -- in the "claims" bucket
  paid_at timestamptz,            -- set when the contractor marks it paid (moves it to Paid claims)
  sent_at timestamptz,            -- when it was last emailed with Send
  edited_at timestamptz,          -- when it was last changed with Edit (after sent_at = needs a corrected re-send)
  created_at timestamptz not null default now()
);
create index claims_user_date on public.claims (user_id, work_date desc);

-- ---------------------------------------------------------------- helpers
create or replace function public.my_company() returns uuid
language sql stable security definer set search_path = public as
$$ select company_id from public.profiles where id = auth.uid() and status = 'active' $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role = 'admin' and status = 'active' from public.profiles where id = auth.uid()), false) $$;

-- New login -> profile in the first company (Star). First person in a company becomes its admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as
$$
declare c uuid;
begin
  select id into c from public.companies order by created_at limit 1;
  insert into public.profiles (id, company_id, role)
  values (new.id, c, case when exists (select 1 from public.profiles where company_id = c) then 'contractor' else 'admin' end);
  return new;
end
$$;
-- Safety net: creates the profile for a login that was added before this file was run.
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

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- API access
-- Newer Supabase projects don't expose new tables automatically. Signed-in users only;
-- row level security below still limits each person to their own data.
grant usage on schema public to authenticated;
grant select, update on public.companies to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.routes to authenticated;
grant select, insert, delete on public.claims to authenticated;
grant update (paid_at, sent_at) on public.claims to authenticated;  -- only the paid and sent dates can change
create or replace function public.accept_terms(version text) returns void
language sql security definer set search_path = public as
$$ update public.profiles set terms_accepted_at = now(), terms_version = left(version, 20) where id = auth.uid() $$;
grant execute on function public.my_company(), public.is_admin(), public.ensure_profile() to authenticated;
grant execute on function public.accept_terms(text) to authenticated;
-- The server (secret key) runs the Team page: it lists a company's people and files invites into it.
grant usage on schema public to service_role;
grant select on public.companies to service_role;
grant select, update on public.profiles to service_role;
grant select, update on public.claims to service_role;   -- Edit claim (server only)

-- ---------------------------------------------------------------- row level security
alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.routes enable row level security;
alter table public.claims enable row level security;

create policy "see my company" on public.companies for select using (id = public.my_company());
create policy "admins edit company rules" on public.companies for update
  using (id = public.my_company() and public.is_admin()) with check (id = public.my_company());

create policy "see my profile" on public.profiles for select using (id = auth.uid());
create policy "edit my profile" on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and company_id = public.my_company() and role = (case when public.is_admin() then 'admin' else 'contractor' end));

create policy "see company routes" on public.routes for select using (company_id = public.my_company());
create policy "add estimated routes" on public.routes for insert
  with check (company_id = public.my_company() and (source in ('estimated', 'tomtom') or public.is_admin()));
create policy "admins edit routes" on public.routes for update using (company_id = public.my_company() and public.is_admin());
create policy "admins delete routes" on public.routes for delete using (company_id = public.my_company() and public.is_admin());

create policy "see my claims" on public.claims for select
  using (user_id = auth.uid() or (company_id = public.my_company() and public.is_admin()));
create policy "add my claims" on public.claims for insert
  with check (user_id = auth.uid() and company_id = public.my_company());
create policy "delete my claims" on public.claims for delete using (user_id = auth.uid());
create policy "mark my claims paid" on public.claims for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------- file storage (all private)
insert into storage.buckets (id, name, public) values
  ('run-sheets', 'run-sheets', false), ('signatures', 'signatures', false), ('claims', 'claims', false);

-- Files live under a folder named after the user's id: <user id>/file.png
create policy "own files read" on storage.objects for select
  using (bucket_id in ('run-sheets', 'signatures', 'claims') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files add" on storage.objects for insert
  with check (bucket_id in ('run-sheets', 'signatures', 'claims') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files replace" on storage.objects for update
  using (bucket_id in ('run-sheets', 'signatures', 'claims') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files delete" on storage.objects for delete
  using (bucket_id in ('run-sheets', 'signatures', 'claims') and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- company #1: Star Scaffolds
insert into public.companies (slug, name, rules) values ('star', 'Star Scaffolds',
  '{"freeMinsPerLeg":30,"centsPerMin":100,"timeFactorPct":95,"skipRectifications":true,"maxLegsPerForm":5,"claimForm":"apr-form","hasPaperForm":true}');

-- Star's starting routes (peak minutes before the 95%), same list as src/lib/star-routes.ts
insert into public.routes (company_id, from_place, to_place, km, peak_mins, two_way, source)
select c.id, r.f, r.t, r.km, r.m, r.two, 'reference'
from public.companies c, (values
  -- Vinnie's own reference times (any street in the suburb)
  ('Newcomb','Tarneit',63,70,true), ('Newcomb','Werribee',55,62,true),
  ('Tarneit','Deanside',21,36,false), ('Deanside','Werribee',33,48,false),
  -- worked out for one site on a past claim (only that street address; 'Newcomb' = the yard)
  ('2 Craigavon Dr, Werribee','3 Tista Cl, Tarneit',13,27,false),
  ('2 Montestella St, Deanside','3 Rivervista Rd, Weir Views',18,28,false),
  ('3 Rivervista Rd, Weir Views','Newcomb',67,78,false),
  ('2 Montestella St, Deanside','Newcomb',83,85,false),
  ('Newcomb','26 Tower Rd, Balwyn North',91,115,false),
  ('26 Tower Rd, Balwyn North','8 Junction St, Ringwood',16,28,false),
  ('8 Junction St, Ringwood','Newcomb',107,130,false),
  ('Newcomb','95 Woods Rd, Truganina',60,67,false),
  ('95 Woods Rd, Truganina','Newcomb',63,70,false),
  ('2 Craigavon Dr, Werribee','20 Sapium View, Manor Lakes',9,18,false),
  ('20 Sapium View, Manor Lakes','9 Peatland Rd, Fraser Rise',40,52,false),
  ('9 Peatland Rd, Fraser Rise','Newcomb',85,95,false),
  ('2 Torenia Dr, Tarneit','14 Stockwhip Dr, Truganina',12,22,false),
  ('14 Stockwhip Dr, Truganina','Newcomb',75,78,false)
) as r(f, t, km, m, two)
where c.slug = 'star';

-- ---------------------------------------------------------------- leg queries (same as fix-11-leg-queries.sql)
create table if not exists public.leg_queries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  claim_id uuid not null references public.claims on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  leg_index int not null check (leg_index >= 0),
  leg_label text not null default '',
  leg_mins int not null default 0,               -- the leg's claimed minutes when the query was made
  extra_mins int not null check (extra_mins between 1 and 300),
  reason text not null check (length(reason) between 3 and 500),
  proof_path text not null,                      -- in the private "query-proof" bucket, under the subbie's folder
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  admin_note text not null default '',
  decided_by uuid references auth.users,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists leg_queries_company on public.leg_queries (company_id, status, created_at desc);
create index if not exists leg_queries_claim on public.leg_queries (claim_id);
alter table public.leg_queries enable row level security;

drop policy if exists "see my leg queries" on public.leg_queries;
create policy "see my leg queries" on public.leg_queries for select
  using (user_id = auth.uid() or (company_id = public.my_company() and public.is_admin()));
drop policy if exists "query my own claim" on public.leg_queries;
create policy "query my own claim" on public.leg_queries for insert
  with check (user_id = auth.uid() and company_id = public.my_company() and status = 'pending' and decided_at is null
    and exists (select 1 from public.claims c where c.id = claim_id and c.user_id = auth.uid()));
drop policy if exists "admins decide leg queries" on public.leg_queries;
create policy "admins decide leg queries" on public.leg_queries for update
  using (company_id = public.my_company() and public.is_admin()) with check (company_id = public.my_company());
drop policy if exists "withdraw my pending query" on public.leg_queries;
create policy "withdraw my pending query" on public.leg_queries for delete
  using (user_id = auth.uid() and status = 'pending');

revoke all on public.leg_queries from anon;
grant select, insert, delete on public.leg_queries to authenticated;
grant update (status, admin_note, decided_by, decided_at) on public.leg_queries to authenticated;
grant all on public.leg_queries to service_role;

-- Proof pictures: private bucket, each person only touches their own folder. Admins see them through short signed links.
insert into storage.buckets (id, name, public) values ('query-proof', 'query-proof', false) on conflict (id) do nothing;
drop policy if exists "own query proof read" on storage.objects;
create policy "own query proof read" on storage.objects for select
  using (bucket_id = 'query-proof' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own query proof upload" on storage.objects;
create policy "own query proof upload" on storage.objects for insert
  with check (bucket_id = 'query-proof' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own query proof delete" on storage.objects;
create policy "own query proof delete" on storage.objects for delete
  using (bucket_id = 'query-proof' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- "Try the demo" sandbox (same as fix-15-demo.sql)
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
