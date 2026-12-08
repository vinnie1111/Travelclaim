-- Run once in Supabase > SQL Editor (for "Edit claim").
-- claims.edited_at = when a saved claim was last changed. If that's after it was sent, the next Send is a correction.
-- The change itself is made by the server with the secret key, so subbies still can't rewrite amounts themselves.
alter table public.claims add column if not exists edited_at timestamptz;
grant select, update on public.claims to service_role;  -- lets the server save an edit
