# TravelClaim: project rules

Read this first, every session.

## What this is
A website that turns a contractor's run sheet into a signed travel claim PDF.
Owner: Vinnie (a scaffold truck operator, not a coder). Phase 1 = he tests it on himself.
Multi-company from day one: every row belongs to a company, each company has its own rules.
Company #1 is Star Scaffolds. No public sign-up or billing yet.

## Stack
- Next.js (App Router, TypeScript, Tailwind) on Vercel. Note: Next 16 renamed middleware to `src/proxy.ts`.
- Supabase (Sydney region): Postgres + Auth (email + password) + Storage. Schema lives in `supabase/schema.sql`.
- Claude API (`claude-sonnet-5-5`) reads run sheet screenshots (`src/lib/runsheet.ts`) and estimates unknown routes.
- PDFs are filled with pdf-lib on the server (`src/lib/pdf.ts`), using `assets/form.pdf` and `assets/hand.ttf`.

## Hard rules
1. Never put secrets in code, commits or chat. Keys live only in Vercel env vars (and `.env.local`, which is git-ignored).
2. The claim maths lives ONLY in `src/lib/engine.ts`. Pages never do their own sums.
3. Every engine change must keep `npm test` green. The tests reproduce Vinnie's real claims:
   30/11/2026 $77, 02/12/2026 $173, 03/12/2026 $71, 04/12/2026 $108 (all at 95%).
4. Leg times are locked: they come only from the company's saved routes or a Claude estimate that is then saved.
   The contractor cannot type minutes or km.
5. Company rules come from `companies.rules` (JSON). Never hard-code Star's numbers outside `DEFAULT_RULES`.
6. Every table has row level security. A user only sees their own claims and their own company's routes.
7. Design: clean and professional, phone-first. One accent colour (cobalt #1f48d6), Archivo for headings + Geist for text. Landing page = public/welcome (scroll-craft, see design/BRIEF.md); app screens use the same tokens in src/app/globals.css.
   Do not show company rules on the claim page (they still apply in code).
8. Test each step on a real run sheet before calling it done.

## Star's rules (company #1)
- $1 per minute over 30 minutes, for every leg: yard > first job, job > job, last job > yard.
- Legs of 30 minutes or less earn $0 and never reduce the total.
- Leg time = 95% of the peak-traffic estimate, rounded half up to a whole minute.
- Several jobs at the same address = one stop. Route order = run sheet order.
- Jobs marked "job rectification" or "photo rectification" are not billed: left off completely.
  "Job Not Ready" jobs ARE billed.
- Up to 5 legs fit on one form.

## Commands
- `npm run dev`: local site at http://localhost:3000
- `npm test`: engine and PDF tests
- `npm run build`: what Vercel runs
