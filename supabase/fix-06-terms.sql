-- Run once in Supabase > SQL Editor (for the "I agree to the Terms and Privacy Policy" tick box).
-- Saves when each person agreed, and to which version of the terms.
alter table public.profiles add column if not exists terms_accepted_at timestamptz;
alter table public.profiles add column if not exists terms_version text;

-- Called by the app when an invited person sets their password and ticks the box.
-- The database stamps the time itself, so it can't be back-dated.
create or replace function public.accept_terms(version text) returns void
language sql security definer set search_path = public as
$$ update public.profiles set terms_accepted_at = now(), terms_version = left(version, 20) where id = auth.uid() $$;
grant execute on function public.accept_terms(text) to authenticated;

-- So "Delete my account" works for someone who added a route: the route stays, it just forgets who added it.
alter table public.routes drop constraint if exists routes_created_by_fkey;
alter table public.routes add constraint routes_created_by_fkey foreign key (created_by) references auth.users on delete set null;
