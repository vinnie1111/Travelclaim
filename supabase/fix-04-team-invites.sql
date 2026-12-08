-- Run once in Supabase > SQL Editor (for the "Team" page, where an admin invites subbies).
-- Lets the server, using the secret key, see who is in each company and put an invited
-- person into the inviting admin's company. Signed-in users get no new access.
grant usage on schema public to service_role;
grant select on public.companies to service_role;
grant select, update on public.profiles to service_role;
