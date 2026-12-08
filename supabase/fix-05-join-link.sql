-- Run once in Supabase > SQL Editor (for the shared join link on the Team page).
-- Each company gets a join code. People who join with it wait as "pending" until an admin
-- approves them: until then they can't see the company, its routes, or make claims.
alter table public.companies add column if not exists join_code text unique;
update public.companies set join_code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) where join_code is null;
alter table public.companies alter column join_code set default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);

alter table public.profiles add column if not exists status text not null default 'active'
  check (status in ('active', 'pending'));

-- Pending people belong to no company as far as the database rules are concerned.
create or replace function public.my_company() returns uuid
language sql stable security definer set search_path = public as
$$ select company_id from public.profiles where id = auth.uid() and status = 'active' $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role = 'admin' and status = 'active' from public.profiles where id = auth.uid()), false) $$;
