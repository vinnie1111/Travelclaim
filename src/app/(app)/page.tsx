import Link from "next/link";
import { getContext, profileComplete } from "@/lib/data";
import { dollars } from "@/lib/engine";

const dayName = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export default async function Claims() {
  const { supabase, profile, user } = await getContext();
  const { data: claims } = await supabase
    .from("claims").select("id, work_date, amount_cents, result")
    .eq("user_id", user.id).order("work_date", { ascending: false }).limit(100);
  const list = claims ?? [];
  const monthKey = new Date().toISOString().slice(0, 7);
  const thisMonth = list.filter(c => c.work_date.startsWith(monthKey)).reduce((s, c) => s + c.amount_cents, 0);

  return (
    <div className="space-y-6">
      {!profileComplete(profile) && (
        <Link href="/profile" className="note block">Finish your profile (yard and signature) before your first claim →</Link>
      )}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Claims</h1>
          <p className="muted">This month: <span className="font-semibold text-slate-800">{dollars(thisMonth)}</span></p>
        </div>
        <Link href="/claims/new" className="btn btn-primary">New claim</Link>
      </div>
      {list.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-medium">No claims yet</p>
          <p className="muted mt-1">Take a screenshot of your run sheet at the end of the day, then tap New claim.</p>
        </div>
      ) : (
        <ul className="card divide-y divide-slate-100">
          {list.map(c => (
            <li key={c.id}>
              <Link href={`/claims/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                <div>
                  <div className="font-medium">{dayName(c.work_date)}</div>
                  <div className="muted">{(c.result?.stops ?? []).map((s: { suburb: string }) => s.suburb).join(" · ")}</div>
                </div>
                <div className="text-lg font-semibold tabular-nums">{dollars(c.amount_cents)}</div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
