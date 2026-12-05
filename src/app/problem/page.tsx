import Link from "next/link";

// Plain-English help for setup problems, instead of a bare "server error".
const PROBLEMS: Record<string, { title: string; fix: React.ReactNode }> = {
  "no-profile": {
    title: "Your login isn't linked to a company yet",
    fix: <>This happens when the login was added before the database setup ran. In Supabase, open <b>SQL Editor</b>, run the file <code>supabase/fix-01-missing-profile.sql</code> from the GitHub repo, then sign in again.</>,
  },
  "no-tables": {
    title: "The database isn't set up yet",
    fix: <>In Supabase, open <b>SQL Editor</b>, run <code>supabase/schema.sql</code> from the GitHub repo, then sign in again. If you did, check that the Vercel setting <code>NEXT_PUBLIC_SUPABASE_URL</code> is the plain project address (ending in <code>.supabase.co</code>, nothing after it).</>,
  },
  "no-company": {
    title: "No company found",
    fix: <>The database has no company yet. Run <code>supabase/schema.sql</code> in Supabase SQL Editor.</>,
  },
};

export default async function Problem({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code = "" } = await searchParams;
  const p = PROBLEMS[code] ?? { title: "Something isn't set up right", fix: <>Send a screenshot of this page to Claude.</> };
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5">
      <div className="font-display text-lg font-bold">Travel<span className="text-accent">Claim</span></div>
      <div className="card space-y-3 p-5">
        <h1 className="text-xl font-semibold">{p.title}</h1>
        <p className="text-[15px] text-ink">{p.fix}</p>
        <p className="muted">Code: {code || "unknown"}</p>
      </div>
      <Link href="/login" className="btn">Back to sign in</Link>
    </main>
  );
}
