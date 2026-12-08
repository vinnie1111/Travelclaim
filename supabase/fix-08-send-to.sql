-- Run once in Supabase > SQL Editor (for "Send" emailing claims to the usual address).
-- companies.claims_email = the company's usual address (set by the admin on the Team page).
-- profiles.send_to       = a person's own address, if theirs is different (set on Profile).
-- claims.sent_at         = when a claim was last emailed, shown as "Sent" in the list.
alter table public.companies add column if not exists claims_email text;
alter table public.profiles add column if not exists send_to text;
alter table public.claims add column if not exists sent_at timestamptz;
grant update (paid_at, sent_at) on public.claims to authenticated;  -- still only these two can change
