import { redirect } from "next/navigation";
import { getContext } from "@/lib/data";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cancelInvite, approve, reject, newJoinLink, joinLinkFor } from "./actions";
import InviteForm from "./InviteForm";
import PersonActions from "./PersonActions";
import JoinLinkCard from "./JoinLinkCard";
import ApproveButtons from "./ApproveButtons";
import ClaimsEmailCard from "./ClaimsEmailCard";
import QueryDecide from "./QueryDecide";
import NotifyCard from "./NotifyCard";
import { emailReady } from "@/lib/email";
import { DEFAULT_RULES, dollars, queryExtra, type Rules } from "@/lib/engine";

interface Person { id: string; name: string; email: string; role: string; pending: boolean; you: boolean }

export default async function Team() {
  const { supabase, profile, company, user } = await getContext();
  if (profile.role !== "admin") redirect("/");
  const admin = supabaseAdmin();

  let people: Person[] = [];
  let waiting: Person[] = [];
  let problem = "";
  let notifyOn = user.user_metadata.notify_requests !== false;
  if (!admin) problem = "Invites need one setting in Vercel: SUPABASE_SECRET_KEY (your Supabase secret key). Add it, then Redeploy.";
  else {
    const { data: rows, error } = await admin.from("profiles").select("*").eq("company_id", company.id);
    if (error) problem = "The database needs a one-off update: run supabase/fix-04-team-invites.sql in Supabase > SQL Editor.";
    else {
      // Each person's login, looked up one by one (a whole-project list would miss people once there are 1,000+ logins).
      const logins = await Promise.all((rows ?? []).map(r => admin.auth.admin.getUserById(r.id).then(x => x.data.user)));
      const byId = new Map(logins.filter(u => !!u).map(u => [u.id, u]));
      // Fresh from the login record (the sign-in cookie can lag behind a change of the switch).
      const me = byId.get(user.id);
      if (me) notifyOn = me.user_metadata?.notify_requests !== false;
      const toPerson = (r: { id: string; full_name: string; role: string }) => {
        const u = byId.get(r.id);
        return {
          id: r.id, name: r.full_name || "", email: company.is_demo ? "" : u?.email ?? "", role: r.role,
          pending: !!u?.invited_at && !u?.user_metadata?.password_set, you: r.id === user.id,
        };
      };
      waiting = (rows ?? []).filter(r => r.status === "pending").map(toPerson);
      people = (rows ?? []).filter(r => r.status !== "pending").map(toPerson).sort((a, b) => Number(b.you) - Number(a.you) || Number(b.pending) - Number(a.pending) || (a.name || a.email).localeCompare(b.name || b.email));
    }
  }
  const pending = people.filter(p => p.pending).length;

  // Leg queries waiting for a decision (table exists after supabase/fix-11-leg-queries.sql).
  const { data: qRows } = await supabase.from("leg_queries").select("*, claim:claims(work_date, rules)")
    .eq("company_id", company.id).eq("status", "pending").order("created_at").limit(50);
  const nameOf = new Map([...people, ...waiting].map(p => [p.id, p.name || p.email]));
  const queries = await Promise.all((qRows ?? []).map(async q => {
    const proof = admin ? (await admin.storage.from("query-proof").createSignedUrl(q.proof_path, 3600)).data?.signedUrl ?? null : null;
    const rules: Rules = { ...DEFAULT_RULES, ...((q.claim?.rules ?? {}) as Partial<Rules>) };
    const day = q.claim?.work_date ? new Date(q.claim.work_date + "T00:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" }) : "";
    return { ...q, who: nameOf.get(q.user_id) || "A contractor", day, proof, x: queryExtra(q.leg_mins, q.extra_mins, rules) };
  }));
  const joinLink = company.join_code ? await joinLinkFor(company.join_code) : null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="title">Team</h1>
        <p className="muted mt-1.5">Bring contractors into your team. They choose their own password and only see their own claims.</p>
      </div>

      {waiting.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="subtitle">Waiting for approval</h2>
            <p className="eyebrow text-amber-700">{waiting.length} new</p>
          </div>
          <ul className="card divide-y divide-line ring-2 ring-amber-200/70">
            {waiting.map(p => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-3 p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-50 font-display text-[15px] font-bold text-amber-700" aria-hidden="true">
                  {(p.name || p.email || "?").charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.name || p.email}</p>
                  <p className="truncate text-sm text-ink-soft">{p.email}</p>
                </div>
                <ApproveButtons id={p.id} name={p.name || p.email} approve={approve} reject={reject} />
              </li>
            ))}
          </ul>
          <p className="muted">Joined with your join link. Approve the people you know. Reject deletes their login.</p>
        </section>
      )}

      {queries.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="subtitle">Queried legs</h2>
            <p className="eyebrow text-amber-700">{queries.length} to check</p>
          </div>
          <ul className="card divide-y divide-line ring-2 ring-amber-200/70">
            {queries.map(q => (
              <li key={q.id} className="space-y-2 p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold">{q.who}</p>
                  <p className="text-sm text-ink-soft">{q.day}</p>
                </div>
                <p className="text-[15px] leading-snug">{q.leg_label}</p>
                <p className="text-sm text-ink-soft">Saved time {q.leg_mins} min · asks +{q.extra_mins} min{q.x.cents > 0 ? ` · ${dollars(q.x.cents)} more` : " · still under the free minutes"}</p>
                <p className="text-sm text-ink-soft/80">&ldquo;{q.reason}&rdquo;</p>
                {q.proof
                  ? <a href={q.proof} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={q.proof} alt="Proof picture" className="max-h-56 w-full object-cover object-top" />
                    </a>
                  : <p className="note">The proof picture needs SUPABASE_SECRET_KEY in Vercel.</p>}
                <QueryDecide id={q.id} />
              </li>
            ))}
          </ul>
          <p className="muted">Approved minutes are paid on top of that one claim. They never change the saved time for anyone else. The contractor sees your answer on their claim.</p>
        </section>
      )}

      {company.is_demo ? (
        <p className="note">In your own portal, this is where you invite contractors: a one-time link by text, or a shared join link you approve. Invites are switched off in the demo.</p>
      ) : problem ? <p className="error">{problem}</p> : (
        <>
          {joinLink
            ? <JoinLinkCard link={joinLink} renew={newJoinLink} />
            : <p className="note">For a shared join link, run <code>supabase/fix-05-join-link.sql</code> once in Supabase &gt; SQL Editor.</p>}
          <InviteForm />
        </>
      )}

      {"claims_email" in company
        ? <ClaimsEmailCard current={company.claims_email ?? ""} />
        : <p className="note">To email claims automatically, run <code>supabase/fix-08-send-to.sql</code> once in Supabase &gt; SQL Editor.</p>}

      {admin && !company.is_demo && <NotifyCard on={notifyOn} email={user.email} ready={emailReady()} />}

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
                {!p.you && !company.is_demo && <PersonActions id={p.id} email={p.email} pending={p.pending} cancel={cancelInvite} />}
              </li>
            ))}
          </ul>
          {!company.is_demo && <p className="muted">Links work once. If one has expired or got lost, tap New link. Password link helps someone who forgot their password.</p>}
        </section>
      )}
    </div>
  );
}
