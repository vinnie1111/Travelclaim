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
  const date = new Date(c.work_date + "T00:00:00").toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const hasPaid = "paid_at" in c; // false until supabase/fix-03-paid-claims.sql has been run
  const paidOn = c.paid_at
    ? new Date(c.paid_at).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Melbourne" })
    : null;

  return (
    <div className="space-y-5">
      <Link href={paidOn ? "/?view=paid" : "/"} className="muted hover:text-accent">← {paidOn ? "Paid claims" : "Claims"}</Link>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{date}</h1>
        {paidOn && <p className="mt-1 inline-flex rounded-full bg-accent-soft px-3 py-1 text-sm font-medium text-accent">Paid {paidOn}</p>}
      </div>
      <Ledger claim={c.result as ClaimResult} />
      <div className="flex flex-wrap items-center gap-3">
        <a href={`/api/claims/${c.id}/pdf`} target="_blank" className="btn btn-primary basis-full">Open PDF</a>
        {hasPaid && (paidOn
          ? <PaidButton ids={[c.id]} paid={false} label="Move back to unpaid" />
          : <PaidButton ids={[c.id]} paid label="Mark as paid" />)}
        <DeleteClaim id={c.id} label={date} after={paidOn ? "/?view=paid" : "/"} />
      </div>
    </div>
  );
}
