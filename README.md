# TravelClaim

Turns a run sheet screenshot into a signed travel claim PDF.

- Project rules for Claude: [CLAUDE.md](CLAUDE.md)
- Database setup: [supabase/schema.sql](supabase/schema.sql)
- Claim maths: [src/lib/engine.ts](src/lib/engine.ts) (tested against real claims in `src/lib/fixtures`)
- PDF filling: [src/lib/pdf.ts](src/lib/pdf.ts)
- Reading screenshots with Claude: [src/lib/runsheet.ts](src/lib/runsheet.ts)

Settings it needs (Vercel > Settings > Environment Variables): see `.env.example`.
