import { notFound, redirect } from "next/navigation";
import { getContext, getRoutes } from "@/lib/data";
import type { Job } from "@/lib/engine";
import EditClaim from "./EditClaim";

export default async function EditClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile, company, user } = await getContext();
  const { data: c } = await supabase.from("claims").select("*").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!c) notFound();
  if (c.paid_at || !("edited_at" in c)) redirect(`/claims/${id}`);
  const routes = (await getRoutes(supabase, company.id)).map(r => r.route);
  const sentOn = c.sent_at
    ? new Date(c.sent_at).toLocaleDateString("en-AU", { day: "numeric", month: "long", timeZone: "Australia/Melbourne" })
    : null;
  return (
    <EditClaim id={id} date={c.work_date} jobs={c.jobs as Job[]} sentOn={sentOn}
      routes={routes} rules={company.rules} yard={{ suburb: profile.yard_suburb, address: profile.yard_address }} />
  );
}
