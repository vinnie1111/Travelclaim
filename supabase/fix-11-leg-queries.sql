-- Run once in Supabase > SQL Editor (for "Query this leg").
-- A subbie can query one leg of their own claim: extra minutes + what happened + a proof picture.
-- The claim itself stays at the saved time. A company admin approves or declines the query.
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
