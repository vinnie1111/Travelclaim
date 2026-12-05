import Link from "next/link";
import { getContext, profileComplete } from "@/lib/data";
import { dollars } from "@/lib/engine";
import { claimFileName } from "@/lib/names";
import SendPdf from "@/components/SendPdf";

const PER_PAGE = 7; // one week of claims per page

const dayName = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export default async function Claims({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { supabase, profile, user } = await getContext();
  const page = Math.max(1, parseInt((await searchParams).page ?? "1", 10) || 1);
  const from = (page - 1) * PER_PAGE;
  const { data: claims, count } = await supabase
    .from("claims").select("id, work_date, amount_cents, result", { count: "exact" })
    .eq("user_id", user.id).order("work_date", { ascending: false }).range(from, from + PER_PAGE - 1);
  const list = claims ?? [];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PER_PAGE));
  const monthKey = new Date().toISOString().slice(0, 7);
  const { data: month } = await supabase.from("claims").select("amount_cents").eq("user_id", user.id).gte("work_date", monthKey + "-01");
  const thisMonth = (month ?? []).reduce((s, c) => s + c.amount_cents, 0);
  const pageTotal = list.reduce((s, c) => s + c.amount_cents, 0);
  const oldest = list[list.length - 1]?.work_date, newest = list[0]?.work_date;
  const d = (iso: string) => iso.split("-").reverse().join("-");
  const allName = oldest === newest ? claimFileName(oldest ?? "") : `Travel_Claims_${d(oldest ?? "")}_to_${d(newest ?? "")}.pdf`;

  return (
    <div className="space-y-6">
      {!profileComplete(profile) && (
        <Link href="/profile" className="note block">Finish your profile (yard and signature) before your first claim →</Link>
      )}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Claims</h1>
          <p className="muted">This month: <span className="font-semibold text-ink">{dollars(thisMonth)}</span></p>
        </div>
        <Link href="/claims/new" className="btn btn-primary">New claim</Link>
      </div>
      {list.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-medium">No claims yet</p>
          <p className="muted mt-1">Take a screenshot of your run sheet at the end of the day, then tap New claim.</p>
        </div>
      ) : (
        <>
          <ul className="card divide-y divide-line overflow-hidden">
            {list.map(c => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <Link href={`/claims/${c.id}`} className="min-w-0 flex-1">
                  <div className="font-medium">{dayName(c.work_date)}</div>
                  <div className="muted truncate">{(c.result?.stops ?? []).map((s: { suburb: string }) => s.suburb).join(" · ")}</div>
                </Link>
                <div className="text-lg font-semibold tabular-nums">{dollars(c.amount_cents)}</div>
                <SendPdf url={`/api/claims/${c.id}/pdf`} fileName={claimFileName(c.work_date)} />
              </li>
            ))}
            <li className="flex items-center gap-3 bg-white/60 px-4 py-3">
              <div className="flex-1">
                <div className="font-medium">{list.length} claim{list.length > 1 ? "s" : ""} on this page</div>
                <div className="muted">All in one PDF</div>
              </div>
              <div className="text-lg font-bold tabular-nums">{dollars(pageTotal)}</div>
              <SendPdf url={`/api/claims/export?ids=${list.map(c => c.id).join(",")}`} fileName={allName} label="Send all" primary />
            </li>
          </ul>
          {pages > 1 && (
            <nav className="flex items-center justify-between">
              {page > 1 ? <Link href={`/?page=${page - 1}`} className="btn">← Newer</Link> : <span />}
              <span className="muted">Page {page} of {pages}</span>
              {page < pages ? <Link href={`/?page=${page + 1}`} className="btn">Older →</Link> : <span />}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
