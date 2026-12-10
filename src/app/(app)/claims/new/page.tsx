import Link from "next/link";
import { getContext, getRoutes, profileComplete } from "@/lib/data";
import NewClaim, { type Existing } from "./NewClaim";
import { CONTRACTORS, demoSamples, melbourneToday } from "@/lib/demo/data";

export default async function NewClaimPage() {
  const { supabase, profile, company, user } = await getContext();
  if (company.is_demo && profile.role === "admin") {
    return (
      <div className="card space-y-3 p-6">
        <p className="font-medium">Contractors make the claims</p>
        <p className="muted">Switch to one of the contractors at the top of the screen, then tap New claim to try it with a sample run sheet.</p>
      </div>
    );
  }
  if (!profileComplete(profile)) {
    return (
      <div className="card space-y-3 p-6">
        <p className="font-medium">First, finish your profile</p>
        <p className="muted">Your yard and signature go on every claim.</p>
        <Link href="/profile" className="btn btn-primary">Go to profile</Link>
      </div>
    );
  }
  // The person's saved claims (small columns only), so a day that already has one can offer "Replace the old claim".
  const mine = (cols: string) => supabase.from("claims").select(cols).eq("user_id", user.id)
    .order("created_at", { ascending: false }).limit(1000).returns<Record<string, string | number | null>[]>();
  const [routeRows, full] = await Promise.all([getRoutes(supabase, company.id), mine("id, work_date, amount_cents, sent_at, paid_at, edited_at")]);
  // Before supabase/fix-09-edit-claims.sql there's no edited_at: still warn about the old claim, but replacing waits.
  const saved = full.error ? await mine("id, work_date, amount_cents") : full;
  const routes = routeRows.map(r => r.route);
  const existing: Existing[] = (saved.data ?? []).map(c => ({
    id: String(c.id), date: String(c.work_date), cents: Number(c.amount_cents),
    sentAt: (c.sent_at as string) ?? null, paidAt: (c.paid_at as string) ?? null, canReplace: !full.error,
  }));
  return (
    <NewClaim
      routes={routes}
      existing={existing}
      home={profile.role === "admin" ? "/?mine=1" : "/"}
      rules={company.rules}
      yard={{ suburb: profile.yard_suburb, address: profile.yard_address }}
      samples={company.is_demo ? demoSamples(CONTRACTORS.find(c => c.full_name === profile.full_name)?.key ?? "sam", melbourneToday()) : undefined}
    />
  );
}
