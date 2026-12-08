import Link from "next/link";
import { getContext, profileComplete } from "@/lib/data";
import { dollars } from "@/lib/engine";
import { claimFileName } from "@/lib/names";
import SendPdf from "@/components/SendPdf";
import { DeleteClaim, PaidButton } from "@/components/ClaimActions";

const PER_PAGE = 7; // one week of claims per page

const dayName = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Melbourne" });

type Row = { id: string; work_date: string; amount_cents: number; result: { stops?: { suburb: string }[] } | null; paid_at?: string | null };

export default async function Claims({ searchParams }: { searchParams: Promise<{ page?: string; view?: string }> }) {
  const { supabase, profile, user } = await getContext();
  const sp = await searchParams;
  const paidView = sp.view === "paid";
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const from = (page - 1) * PER_PAGE;
  const link = (p: number) => `/?${paidView ? "view=paid&" : ""}page=${p}`;

  // Claims waiting to be paid, or the paid ones. If the paid step hasn't been added to the database yet, show everything.
  const query = (withPaid: boolean) => {
    let q = supabase.from("claims").select(`id, work_date, amount_cents, result${withPaid ? ", paid_at" : ""}`, { count: "exact" }).eq("user_id", user.id);
    if (withPaid) q = paidView ? q.not("paid_at", "is", null) : q.is("paid_at", null);
    return q.order("work_date", { ascending: false }).range(from, from + PER_PAGE - 1);
  };
  let res = await query(true);
  const needsSetup = !!res.error && /paid_at/.test(res.error.message);
  if (needsSetup) res = await query(false);
  const list = (needsSetup && paidView ? [] : (res.data ?? [])) as unknown as Row[];
  const count = needsSetup && paidView ? 0 : (res.count ?? 0);
  const pages = Math.max(1, Math.ceil(count / PER_PAGE));

  const monthKey = new Date().toISOString().slice(0, 7);
  const { data: month } = await supabase.from("claims").select("amount_cents").eq("user_id", user.id).gte("work_date", monthKey + "-01");
  const thisMonth = (month ?? []).reduce((s, c) => s + c.amount_cents, 0);
  const pageTotal = list.reduce((s, c) => s + c.amount_cents, 0);
  const oldest = list[list.length - 1]?.work_date, newest = list[0]?.work_date;
  const d = (iso: string) => iso.split("-").reverse().join("-");
  const allName = oldest === newest ? claimFileName(oldest ?? "") : `Travel_Claims_${d(oldest ?? "")}_to_${d(newest ?? "")}.pdf`;
  const ids = list.map(c => c.id);

  const tab = (active: boolean) =>
    `flex-1 rounded-full px-4 py-2 text-center text-[15px] font-semibold transition ${active ? "bg-white text-ink shadow-[0_4px_12px_-6px_rgba(15,21,36,0.3)]" : "text-ink-soft hover:text-ink"}`;

  return (
    <div className="space-y-6">
      {!profileComplete(profile) && (
        <Link href="/profile" className="note block">Finish your profile (yard and signature) before your first claim →</Link>
      )}
      {needsSetup && (
        <p className="note">Paid claims need one database step: in Supabase SQL Editor, run <code>supabase/fix-03-paid-claims.sql</code> from the GitHub repo.</p>
      )}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{paidView ? "Paid claims" : "Claims"}</h1>
          <p className="muted">This month: <span className="font-semibold text-ink">{dollars(thisMonth)}</span></p>
        </div>
        <Link href="/claims/new" className="btn btn-primary">New claim</Link>
      </div>
      <nav aria-label="Claim lists" className="flex gap-1 rounded-full border border-white bg-white/50 p-1 backdrop-blur-md">
        <Link href="/" className={tab(!paidView)} aria-current={!paidView ? "page" : undefined}>To be paid</Link>
        <Link href="/?view=paid" className={tab(paidView)} aria-current={paidView ? "page" : undefined}>Paid claims</Link>
      </nav>
      {list.length === 0 ? (
        <div className="card p-8 text-center">
          {paidView ? (
            <>
              <p className="font-medium">No paid claims yet</p>
              <p className="muted mt-1">When Star pays you, open a claim and tap Mark as paid (or Mark all paid under a week) and it moves here.</p>
            </>
          ) : (
            <>
              <p className="font-medium">No claims waiting to be paid</p>
              <p className="muted mt-1">Take a screenshot of your run sheet at the end of the day, then tap New claim.</p>
            </>
          )}
        </div>
      ) : (
        <>
          <ul className="card divide-y divide-line overflow-hidden">
            {list.map(c => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <Link href={`/claims/${c.id}`} className="min-w-0 flex-1">
                  <div className="font-medium">{dayName(c.work_date)}</div>
                  <div className="muted truncate">
                    {c.paid_at ? `Paid ${shortDate(c.paid_at)} · ` : ""}
                    {(c.result?.stops ?? []).map(s => s.suburb).join(" · ")}
                  </div>
                </Link>
                <div className="text-lg font-semibold tabular-nums">{dollars(c.amount_cents)}</div>
                <SendPdf url={`/api/claims/${c.id}/pdf`} fileName={claimFileName(c.work_date)} />
                <DeleteClaim id={c.id} label={dayName(c.work_date)} compact />
              </li>
            ))}
            <li className="flex flex-wrap items-center gap-3 bg-white/60 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{list.length} claim{list.length > 1 ? "s" : ""} on this page</div>
                <div className="muted">{paidView ? "Total paid" : "All in one PDF"}</div>
              </div>
              <div className="text-lg font-bold tabular-nums">{dollars(pageTotal)}</div>
              <SendPdf url={`/api/claims/export?ids=${ids.join(",")}`} fileName={allName} label="Send all" primary />
              {!paidView && !needsSetup && (
                <div className="flex basis-full justify-end">
                  <PaidButton ids={ids} paid label="Mark all paid"
                    confirmText={`Mark ${list.length === 1 ? "this claim" : `all ${list.length} claims on this page`} as paid (${dollars(pageTotal)})? ${list.length === 1 ? "It moves" : "They move"} to Paid claims.`} />
                </div>
              )}
            </li>
          </ul>
          {pages > 1 && (
            <nav className="flex items-center justify-between">
              {page > 1 ? <Link href={link(page - 1)} className="btn">← Newer</Link> : <span />}
              <span className="muted">Page {page} of {pages}</span>
              {page < pages ? <Link href={link(page + 1)} className="btn">Older →</Link> : <span />}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
