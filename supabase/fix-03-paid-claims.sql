-- Fix 3 (8 Dec 2026): "Paid claims". Run this once in Supabase > SQL Editor > New query > Run.
-- Adds a "paid" date to each claim and lets each person mark ONLY their own claims as paid.
-- Nothing else on a claim can be changed (the amount and legs stay locked).

alter table public.claims add column if not exists paid_at timestamptz;

grant update (paid_at) on public.claims to authenticated;

drop policy if exists "mark my claims paid" on public.claims;
create policy "mark my claims paid" on public.claims for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
