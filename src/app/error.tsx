"use client";

// Shown instead of a bare "server error". The reference helps find the exact error in Vercel > Logs.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5">
      <div className="card space-y-3 p-5">
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="text-[15px] text-slate-700">Try again. If it keeps happening, send a screenshot of this page to Claude.</p>
        <p className="muted break-all">Reference: {error.digest ?? error.message}</p>
      </div>
      <button className="btn" onClick={reset}>Try again</button>
    </main>
  );
}
