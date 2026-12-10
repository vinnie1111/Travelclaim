-- fix-14: each company picks what its claim PDF looks like.
-- New companies get the clean TravelClaim travel report. This keeps company #1 (slug 'star')
-- on its own paper Additional Payment Request Form, and lets its admins switch on the Rules page.
-- Safe to run more than once, and safe to run before the new code goes live (old code ignores these settings).
update public.companies
set rules = rules || '{"claimForm": "apr-form", "hasPaperForm": true}'::jsonb
where slug = 'star';

-- Check: the star row should show apr-form | true (any other company: empty = travel report)
select slug, rules->>'claimForm' as claim_pdf, rules->>'hasPaperForm' as has_paper_form from public.companies;
