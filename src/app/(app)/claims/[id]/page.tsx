import Link from "next/link";
import { notFound } from "next/navigation";
import { getContext } from "@/lib/data";
import type { ClaimResult } from "@/lib/engine";
import Ledger from "@/components/Ledger";
import { DeleteClaim, PaidButton } from "@/components/ClaimActions";

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await getContext();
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

  return (
    <div className="space-y-6">
      <div>
        <Link href={paidOn ? "/?view=paid" : "/"} className="back">← {paidOn ? "Paid claims" : "Claims"}</Link>
        <p className="eyebrow mt-5">{weekday}</p>
        <h1 className="title mt-1">{dayMonth}</h1>
        {paidOn && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[13px] font-semibold text-emerald-700">
          <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Paid {paidOn}</p>}
      </div>
      <Ledger claim={c.result as ClaimResult} />
      <div className="grid grid-cols-2 gap-3">
        <a href={`/api/claims/${c.id}/pdf`} target="_blank" className="btn btn-primary col-span-2 min-h-12 text-base">Open PDF</a>
        {hasPaid && (paidOn
          ? <PaidButton ids={[c.id]} paid={false} label="Move back to unpaid" />
          : <PaidButton ids={[c.id]} paid label="Mark as paid" />)}
        <DeleteClaim id={c.id} label={date} after={paidOn ? "/?view=paid" : "/"} />
      </div>
    </div>
  );
}
