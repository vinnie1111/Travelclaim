import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getContext } from "@/lib/data";
import type { ClaimResult } from "@/lib/engine";
import Ledger from "@/components/Ledger";

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getContext();
  const { data: c } = await supabase.from("claims").select("*").eq("id", id).single();
  if (!c) notFound();
  const date = new Date(c.work_date + "T00:00:00").toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  async function remove() {
    "use server";
    const { supabase } = await getContext();
    const paths = { claims: c.pdf_path, "run-sheets": c.screenshot_path };
    for (const [bucket, p] of Object.entries(paths)) if (p) await supabase.storage.from(bucket).remove([p]);
    await supabase.from("claims").delete().eq("id", id).eq("user_id", user.id);
    redirect("/");
  }

  return (
    <div className="space-y-5">
      <Link href="/" className="muted hover:text-accent">← Claims</Link>
      <h1 className="text-2xl font-bold tracking-tight">{date}</h1>
      <Ledger claim={c.result as ClaimResult} />
      <div className="flex flex-wrap gap-3">
        <a href={`/api/claims/${c.id}/pdf`} target="_blank" className="btn btn-primary flex-1">Open PDF</a>
        <form action={remove}>
          <button className="btn btn-danger">Delete</button>
        </form>
      </div>
    </div>
  );
}
