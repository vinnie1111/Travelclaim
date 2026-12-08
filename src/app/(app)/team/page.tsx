import { redirect } from "next/navigation";
import { getContext } from "@/lib/data";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cancelInvite } from "./actions";
import InviteForm from "./InviteForm";
import PersonActions from "./PersonActions";

interface Person { id: string; name: string; email: string; role: string; pending: boolean; you: boolean }

export default async function Team() {
  const { profile, company, user } = await getContext();
  if (profile.role !== "admin") redirect("/");
  const admin = supabaseAdmin();

  let people: Person[] = [];
  let problem = "";
  if (!admin) problem = "Invites need one setting in Vercel: SUPABASE_SECRET_KEY (your Supabase secret key). Add it, then Redeploy.";
  else {
    const { data: rows, error } = await admin.from("profiles").select("id, full_name, role").eq("company_id", company.id);
    if (error) problem = "The database needs a one-off update: run supabase/fix-04-team-invites.sql in Supabase > SQL Editor.";
    else {
      const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
      const byId = new Map((list?.users ?? []).map(u => [u.id, u]));
      people = (rows ?? []).map(r => {
        const u = byId.get(r.id);
        return {
          id: r.id, name: r.full_name || "", email: u?.email ?? "", role: r.role,
          pending: !!u?.invited_at && !u?.user_metadata?.password_set, you: r.id === user.id,
        };
      }).sort((a, b) => Number(b.you) - Number(a.you) || Number(b.pending) - Number(a.pending) || (a.name || a.email).localeCompare(b.name || b.email));
    }
  }
  const pending = people.filter(p => p.pending).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="title">Team</h1>
        <p className="muted mt-1.5">Invite subbies to {company.name}. They get a link, choose their own password, and only see their own claims.</p>
      </div>

      {problem ? <p className="error">{problem}</p> : <InviteForm />}

      {people.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="subtitle">People</h2>
            <p className="eyebrow">{people.length - pending} joined{pending ? ` · ${pending} invited` : ""}</p>
          </div>
          <ul className="card divide-y divide-line">
            {people.map(p => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
                <span className={`grid size-10 shrink-0 place-items-center rounded-full font-display text-[15px] font-bold ${p.pending ? "border border-dashed border-line text-ink-soft" : "bg-accent-soft text-accent"}`} aria-hidden="true">
                  {(p.name || p.email || "?").charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.name || p.email}{p.you && <span className="font-normal text-ink-soft"> (you)</span>}</p>
                  {p.name && <p className="truncate text-sm text-ink-soft">{p.email}</p>}
                  <p className={`mt-0.5 text-[13px] font-medium ${p.pending ? "text-amber-700" : "text-ink-soft/70"}`}>
                    {p.pending ? "Invite not used yet" : p.role === "admin" ? "Admin" : "Joined"}
                  </p>
                </div>
                {!p.you && <PersonActions id={p.id} email={p.email} pending={p.pending} cancel={cancelInvite} />}
              </li>
            ))}
          </ul>
          <p className="muted">Links work once. If one has expired or got lost, tap New link. Password link helps someone who forgot their password.</p>
        </section>
      )}
    </div>
  );
}
