import Link from "next/link";
import { redirect } from "next/navigation";
import ClaimsSwitch from "@/components/ClaimsSwitch";
import { getContext, profileComplete, sendToFor } from "@/lib/data";
import { emailReady } from "@/lib/email";
import { dollars } from "@/lib/engine";
import { claimFileName } from "@/lib/names";
import SendPdf from "@/components/SendPdf";
import { DeleteAll, DeleteClaim, PaidButton } from "@/components/ClaimActions";

const PER_PAGE = 7; // one week of claims per page

const dayName = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
// "Fri 4 Dec" for the list (the year is shown only when it isn't this year).
const listDate = (iso: string) => {
  const d = new Date(iso + "T00:00:00");
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", ...(thisYear ? {} : { year: "numeric" }) }).replace(",", "");
};
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Melbourne" });

type Row = { id: string; work_date: string; amount_cents: number; result: { stops?: { suburb: string }[] } | null; paid_at?: string | null; sent_at?: string | null; edited_at?: string | null };

export default async function Claims({ searchParams }: { searchParams: Promise<{ page?: string; view?: string; mine?: string }> }) {
  const { supabase, profile, user, company } = await getContext();
  const emailTo = emailReady() || company.is_demo ? sendToFor(profile, company) || null : null;
  const sp = await searchParams;
  const paidView = sp.view === "paid";
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const from = (page - 1) * PER_PAGE;
  const link = (p: number) => `/?${paidView ? "view=paid&" : ""}page=${p}`;

  // Claims waiting to be paid, or the paid ones. If the paid step hasn't been added to the database yet, show everything.
  const query = (withPaid: boolean, withSent = withPaid) => {
    let q = supabase.from("claims").select(`id, work_date, amount_cents, result${withPaid ? ", paid_at" : ""}${withSent ? ", sent_at, edited_at" : ""}`, { count: "exact" }).eq("user_id", user.id);
    if (withPaid) q = paidView ? q.not("paid_at", "is", null) : q.is("paid_at", null);
    return q.order("work_date", { ascending: false }).range(from, from + PER_PAGE - 1);
  };
  const monthKey = new Date().toISOString().slice(0, 7);
  // The list and this month's total are fetched at the same time.
  const [first, { data: month }] = await Promise.all([
    query(true),
    supabase.from("claims").select("amount_cents").eq("user_id", user.id).gte("work_date", monthKey + "-01"),
  ]);
  let res = first;
  if (res.error && /sent_at|edited_at/.test(res.error.message)) res = await query(true, false); // before fix-08 / fix-09
  const needsSetup = !!res.error && /paid_at/.test(res.error.message);
  if (needsSetup) res = await query(false);
  const list = (needsSetup && paidView ? [] : (res.data ?? [])) as unknown as Row[];
  const count = needsSetup && paidView ? 0 : (res.count ?? 0);
  const pages = Math.max(1, Math.ceil(count / PER_PAGE));
  const isAdmin = profile.role === "admin";
  // An office admin with no claims of their own lands on the team's claims instead of an empty list.
  if (isAdmin && !paidView && !sp.mine && page === 1 && count === 0 && !res.error) {
    const { count: ever } = await supabase.from("claims").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    if (!ever) redirect("/claims/team");
  }

  const thisMonth = (month ?? []).reduce((s, c) => s + c.amount_cents, 0);
  const pageTotal = list.reduce((s, c) => s + c.amount_cents, 0);
  const oldest = list[list.length - 1]?.work_date, newest = list[0]?.work_date;
  const d = (iso: string) => iso.split("-").reverse().join("-");
  const allName = oldest === newest ? claimFileName(oldest ?? "") : `Travel_Claims_${d(oldest ?? "")}_to_${d(newest ?? "")}.pdf`;
  const ids = list.map(c => c.id);
  // Edited after it was sent: needs a corrected re-send. Send all only sends claims that haven't gone yet (or changed).
  const changed = (c: Row) => !!(c.sent_at && c.edited_at && c.edited_at > c.sent_at);
  const unsent = emailTo ? list.filter(c => !c.sent_at || changed(c)).map(c => c.id) : ids;

  const tab = (active: boolean) =>
    `flex-1 rounded-full px-4 py-2 text-center text-[14px] font-semibold tracking-[-0.01em] transition ${active ? "bg-white text-ink shadow-[0_1px_2px_rgba(15,21,36,0.08),0_4px_10px_-4px_rgba(15,21,36,0.18)]" : "text-ink-soft hover:text-ink"}`;

  return (
    <div className="space-y-6">
      {!profileComplete(profile) && !(company.is_demo && profile.role === "admin") && (
        <Link href="/profile" className="note block">Finish your profile (yard and signature) before your first claim →</Link>
      )}
      {needsSetup && (
        <p className="note">Paid claims need one database step: in Supabase SQL Editor, run <code>supabase/fix-03-paid-claims.sql</code> from the GitHub repo.</p>
      )}
      <h1 className="sr-only">{paidView ? "Paid claims" : "Claims"}</h1>
      {isAdmin && <ClaimsSwitch team={false} />}
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow">This month</p>
          <p className="money mt-0.5 text-[34px] leading-none">{dollars(thisMonth)}</p>
        </div>
        <Link href="/claims/new" className="btn btn-primary hidden pl-4 sm:inline-flex">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          New claim
        </Link>
      </div>
      <nav aria-label="Claim lists" className="segment">
        <Link href="/" className={tab(!paidView)} aria-current={!paidView ? "page" : undefined}>To be paid</Link>
        <Link href="/?view=paid" className={tab(paidView)} aria-current={paidView ? "page" : undefined}>Paid claims</Link>
      </nav>
      {list.length === 0 ? (
        <div className="card px-6 py-10 text-center">
          {paidView ? (
            <>
              <p className="subtitle">No paid claims yet</p>
              <p className="muted mx-auto mt-1.5 max-w-xs">When you get paid, open a claim and tap Mark as paid (or Mark all paid under a week) and it moves here.</p>
            </>
          ) : (
            <>
              <p className="subtitle">No claims waiting to be paid</p>
              <p className="muted mx-auto mt-1.5 max-w-xs">At the end of the day, tap New claim and take a photo or screenshot of your run sheet.</p>
            </>
          )}
        </div>
      ) : (
        <>
          <ul className="card divide-y divide-line/70 overflow-hidden">
            {list.map(c => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-4 has-[[data-gone]]:hidden">
                <Link href={`/claims/${c.id}`} className="group min-w-0 flex-1">
                  <div className="text-[16px] font-semibold tracking-[-0.01em] group-hover:text-accent">{listDate(c.work_date)}</div>
                  <div className="muted mt-0.5 truncate">
                    {c.paid_at ? `Paid ${shortDate(c.paid_at)} · ` : changed(c) ? <span className="font-medium text-amber-700">Edited · </span> : c.sent_at && !emailTo ? `Sent ${shortDate(c.sent_at)} · ` : ""}
                    {(c.result?.stops ?? []).map(s => s.suburb).join(" · ")}
                  </div>
                  <div className="money mt-1.5 text-[19px]">{dollars(c.amount_cents)}</div>
                </Link>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 has-[[role=alertdialog]]:basis-full [&:has([role=alertdialog])>:not([role=alertdialog])]:hidden">
                  <SendPdf url={`/api/claims/${c.id}/pdf`} fileName={claimFileName(c.work_date)} emailTo={emailTo} ids={[c.id]}
                    sentOn={c.sent_at ? shortDate(c.sent_at) : null} changed={changed(c)} />
                  <DeleteClaim id={c.id} label={dayName(c.work_date)} compact />
                </div>
              </li>
            ))}
            <li className="bg-[#f4f6fa]/50 px-5 py-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="eyebrow">{paidView ? "Total paid" : "This page"} · {list.length} claim{list.length > 1 ? "s" : ""}</span>
                <span className="money text-[22px]">{dollars(pageTotal)}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                {!paidView && !needsSetup && (
                  <PaidButton ids={ids} paid label="Mark all paid" small
                    confirmText={`Mark ${list.length === 1 ? "this claim" : `all ${list.length} claims on this page`} as paid (${dollars(pageTotal)})? ${list.length === 1 ? "It moves" : "They move"} to Paid claims.`} />
                )}
                {unsent.length === 0 ? (
                  <span className="btn btn-sm pointer-events-none border-emerald-200 bg-emerald-50 text-emerald-700">
                    <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    All sent
                  </span>
                ) : (
                  <SendPdf key={unsent.join()} url={`/api/claims/export?ids=${unsent.join(",")}`} fileName={allName} primary emailTo={emailTo} ids={unsent}
                    label={unsent.length === ids.length ? "Send all as one PDF" : `Send the ${unsent.length} not sent`} />
                )}
              </div>
              {unsent.length > 0 && unsent.length < ids.length && (
                <p className="mt-2 text-right text-[13px] text-ink-soft">Claims already sent are left out, so the office doesn&apos;t get them twice.</p>
              )}
              <div className="mt-3 flex justify-center border-t border-line/70 pt-2">
                <DeleteAll ids={ids} total={dollars(pageTotal)} />
              </div>
            </li>
          </ul>
          {pages > 1 && (
            <nav className="flex items-center justify-between">
              {page > 1 ? <Link href={link(page - 1)} className="btn btn-sm">← Newer</Link> : <span />}
              <span className="muted">Page {page} of {pages}</span>
              {page < pages ? <Link href={link(page + 1)} className="btn btn-sm">Older →</Link> : <span />}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
