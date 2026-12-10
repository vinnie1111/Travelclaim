import Link from "next/link";
import { notFound } from "next/navigation";
import { getContext, sendToFor } from "@/lib/data";
import { emailReady } from "@/lib/email";
import { claimFileName } from "@/lib/names";
import SendPdf from "@/components/SendPdf";
import { DEFAULT_RULES, dollars, queryExtra, type ClaimResult, type Rules } from "@/lib/engine";
import QueryLeg, { WithdrawQuery } from "./QueryLeg";
import Ledger from "@/components/Ledger";
import { DeleteClaim, PaidButton } from "@/components/ClaimActions";

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile, company, user } = await getContext();
  const emailTo = emailReady() || company.is_demo ? sendToFor(profile, company) || null : null;
  const { data: c } = await supabase.from("claims").select("*").eq("id", id).single();
  if (!c) notFound();
  const day = new Date(c.work_date + "T00:00:00");
  const date = day.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const weekday = day.toLocaleDateString("en-AU", { weekday: "long" });
  const dayMonth = day.toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
  const hasPaid = "paid_at" in c; // false until supabase/fix-03-paid-claims.sql has been run
  const paidOn = c.paid_at
    ? new Date(c.paid_at).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Melbourne" })
    : null;
  const short = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Melbourne" });
  const changed = !!(c.sent_at && c.edited_at && c.edited_at > c.sent_at);
  // Leg queries (after supabase/fix-11-leg-queries.sql; until then there are none).
  const { data: qs, error: qErr } = await supabase.from("leg_queries").select("*").eq("claim_id", c.id).order("created_at");
  const queries = qs ?? [];
  const rules: Rules = { ...DEFAULT_RULES, ...(c.rules as Partial<Rules>) };
  const result = c.result as ClaimResult;
  const canQuery = !qErr && !paidOn && c.user_id === user.id && result.legs.length > 0;
  const canEdit = "edited_at" in c && !paidOn && c.user_id === user.id; // after supabase/fix-09-edit-claims.sql

  return (
    <div className="space-y-6">
      <div>
        <Link href={paidOn ? "/?view=paid" : profile.role === "admin" ? "/?mine=1" : "/"} className="back">← {paidOn ? "Paid claims" : "Claims"}</Link>
        <p className="eyebrow mt-5">{weekday}</p>
        <h1 className="title mt-1">{dayMonth}</h1>
        {paidOn && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[13px] font-semibold text-emerald-700">
          <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Paid {paidOn}</p>}
        {!paidOn && changed && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[13px] font-semibold text-amber-800">
          Changed since it was sent {short(c.sent_at)}. Tap Send correction.</p>}
        {!paidOn && c.sent_at && !changed && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[13px] font-semibold text-accent">
          <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Sent {new Date(c.sent_at).toLocaleDateString("en-AU", { day: "numeric", month: "long", timeZone: "Australia/Melbourne" })}</p>}
      </div>
      <Ledger claim={result} />
      {queries.length > 0 && (
        <section className="space-y-3">
          <h2 className="subtitle">Queried legs</h2>
          <ul className="card divide-y divide-line">
            {queries.map(q => {
              const x = queryExtra(q.leg_mins, q.extra_mins, rules);
              const pill = q.status === "approved" ? "bg-emerald-50 text-emerald-700" : q.status === "declined" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800";
              return (
                <li key={q.id} className="space-y-1.5 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[15px] leading-snug">{q.leg_label}</p>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${pill}`}>
                      {q.status === "approved" ? "Approved" : q.status === "declined" ? "Declined" : "Waiting for office"}
                    </span>
                  </div>
                  <p className="text-sm text-ink-soft">{q.leg_mins} min + {q.extra_mins} min asked{x.cents > 0 ? ` = ${dollars(x.cents)} more` : " (still under the free minutes)"}</p>
                  <p className="text-sm text-ink-soft/80">&ldquo;{q.reason}&rdquo;</p>
                  {q.admin_note && <p className="text-sm text-ink-soft/80">Office: {q.admin_note}</p>}
                  {q.status === "pending" && c.user_id === user.id && <WithdrawQuery id={q.id} />}
                </li>
              );
            })}
          </ul>
          <p className="muted">The claim form keeps the saved times. Approved extra minutes are paid on top.</p>
        </section>
      )}
      <div className="grid grid-cols-2 gap-3">
        {emailTo && <SendPdf url={`/api/claims/${c.id}/pdf`} fileName={claimFileName(c.work_date)} emailTo={emailTo} ids={[c.id]} primary={!c.sent_at || changed} wide
          sentOn={c.sent_at ? short(c.sent_at) : null} changed={changed} />}
        {canQuery && <QueryLeg claimId={c.id} userId={user.id} legs={result.legs.map((l, index) => ({ index, label: l.label, mins: l.mins }))} />}
        {canEdit && <Link href={`/claims/${c.id}/edit`} className="btn col-span-2 min-h-12 text-base">Edit claim</Link>}
        <a href={`/api/claims/${c.id}/pdf`} target="_blank" className={`btn col-span-2 min-h-12 text-base ${emailTo ? "" : "btn-primary"}`}>Open PDF</a>
        {hasPaid && (paidOn
          ? <PaidButton ids={[c.id]} paid={false} label="Move back to unpaid" />
          : <PaidButton ids={[c.id]} paid label="Mark as paid" />)}
        <DeleteClaim id={c.id} label={date} after={paidOn ? "/?view=paid" : profile.role === "admin" ? "/?mine=1" : "/"} />
      </div>
    </div>
  );
}
