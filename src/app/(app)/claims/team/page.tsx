import Link from "next/link";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/data";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { dollars } from "@/lib/engine";
import { addDays, pickWeek, todayMelbourne, weekDays, weekLabel, weekStart } from "@/lib/weeks";
import SendPdf from "@/components/SendPdf";
import ClaimsSwitch from "@/components/ClaimsSwitch";
import { PaidButton } from "@/components/ClaimActions";
import PersonPicker from "./PersonPicker";

type Claim = { id: string; user_id: string; work_date: string; amount_cents: number; paid_at: string | null; result: { stops?: { suburb: string }[] } | null };
type Person = { id: string; name: string; company: string; claims: Claim[]; total: number; toPay: number; unpaid: string[]; queried: number };

// Claims are whole dollars under per-minute rules, so drop the ".00" in this busy screen, and add thousands commas.
const money = (cents: number) => cents % 100 ? dollars(cents) : "$" + (cents / 100).toLocaleString("en-AU");
const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-AU", { ...opts, timeZone: "UTC" }).replace(",", "");
const paidDay = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Melbourne" });
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join("") || "?";
const HUES = ["#2d6cdf", "#0f8a6a", "#b4581f", "#7a4cc9", "#c23b6b", "#3b7d99", "#8a6d0f", "#4a5bd1"];
const hue = (id: string) => HUES[[...id].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7) % HUES.length];
const pdfLink = (ids: string[]) => ids.length === 1 ? `/api/claims/${ids[0]}/pdf` : `/api/claims/export?ids=${ids.join(",")}`;
const weekPdfName = (monday: string) => `Travel_Claims_week_of_${monday.split("-").reverse().join("-")}.pdf`;

const Tick = () => <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const FileIcon = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></svg>;
const Avatar = ({ p, size = 36 }: { p: Person; size?: number }) => (
  <span aria-hidden="true" className="font-display grid shrink-0 place-items-center rounded-full text-[13px] font-bold text-white" style={{ width: size, height: size, background: hue(p.id) }}>{initials(p.name)}</span>
);
const PaidPill = ({ text = "Paid" }: { text?: string }) => <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap text-emerald-700 ring-1 ring-emerald-200"><Tick /> {text}</span>;
const QueryPill = ({ n }: { n: number }) => <Link href="/team" className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100">{n} leg{n > 1 ? "s" : ""} queried</Link>;

/**
 * Office screen (team admins): every contractor's claims for one week, with totals, PDFs and Mark paid.
 * Claims still get emailed to the office as before; this is one place to see and tick them off.
 */
export default async function TeamClaims({ searchParams }: { searchParams: Promise<{ week?: string; who?: string }> }) {
  const { supabase, profile, company, user } = await getContext();
  if (profile.role !== "admin") redirect("/");
  const sp = await searchParams;
  const monday = pickWeek(sp.week);
  const days = weekDays(monday);
  const thisWeek = weekStart(todayMelbourne());
  const go = (week: string, who = "") => `/claims/team?week=${week}${who ? `&who=${who}` : ""}`;

  // Row level security returns the whole company's claims to an admin. Names come from profiles, which only the
  // server's secret key can read for other people (the Team page works the same way).
  const admin = supabaseAdmin();
  const [{ data: rows, error }, { data: names }] = await Promise.all([
    supabase.from("claims").select("id, user_id, work_date, amount_cents, paid_at, result")
      .eq("company_id", company.id).gte("work_date", days[0]).lte("work_date", days[6]).order("work_date").limit(1000),
    admin ? admin.from("profiles").select("id, full_name, form_name, contractor_company").eq("company_id", company.id) : Promise.resolve({ data: [] }),
  ]);
  const claims = (rows ?? []) as Claim[];
  // Office admins don't make claims, so they get no My claims switch. An admin who also claims (testing as a contractor) does.
  const { count: own } = await supabase.from("claims").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  const { data: qs } = claims.length
    ? await supabase.from("leg_queries").select("claim_id").eq("company_id", company.id).eq("status", "pending").in("claim_id", claims.map(c => c.id))
    : { data: [] };
  const queried = new Map<string, number>();
  for (const q of qs ?? []) queried.set(q.claim_id, (queried.get(q.claim_id) ?? 0) + 1);

  type Name = { id: string; full_name: string; form_name: string; contractor_company: string };
  const nameOf = new Map(((names ?? []) as Name[]).map(n => [n.id, { name: n.full_name || n.form_name || "", company: n.contractor_company ?? "" }]));
  const byPerson = new Map<string, Person>();
  for (const c of claims) {
    let p = byPerson.get(c.user_id);
    if (!p) {
      const n = nameOf.get(c.user_id);
      p = { id: c.user_id, name: n?.name || (c.user_id === profile.id ? profile.full_name || "You" : "Contractor"), company: n?.company ?? "", claims: [], total: 0, toPay: 0, unpaid: [], queried: 0 };
      byPerson.set(c.user_id, p);
    }
    p.claims.push(c);
    p.total += c.amount_cents;
    if (!c.paid_at) { p.toPay += c.amount_cents; p.unpaid.push(c.id); }
    p.queried += queried.get(c.id) ?? 0;
  }
  const people = [...byPerson.values()].sort((a, b) => a.name.localeCompare(b.name));
  const who = sp.who && byPerson.has(sp.who) ? byPerson.get(sp.who)! : null;

  const toPay = people.reduce((s, p) => s + p.toPay, 0);
  const total = people.reduce((s, p) => s + p.total, 0);
  const unpaid = people.flatMap(p => p.unpaid);
  const paidCount = claims.length - unpaid.length;
  const queriedCount = people.reduce((s, p) => s + p.queried, 0);
  // Monday to Friday always; Saturday and Sunday only when someone worked them.
  const cols = days.filter((d, i) => i < 5 || claims.some(c => c.work_date === d));
  const label = weekLabel(monday);

  const weekSwitch = (
    <div className="card flex items-center justify-between gap-3 px-3 py-2.5 sm:w-auto sm:px-4">
      <Link href={go(addDays(monday, -7), who?.id)} aria-label="Previous week" className="btn btn-sm btn-icon">‹</Link>
      <div className="min-w-0 text-center sm:min-w-[150px]">
        <div className="eyebrow">{monday === thisWeek ? "This week" : monday === addDays(thisWeek, -7) ? "Last week" : "Week"}</div>
        <div className="font-display text-[16px] font-bold tracking-[-0.02em]">{label}</div>
      </div>
      {monday < thisWeek
        ? <Link href={go(addDays(monday, 7), who?.id)} aria-label="Next week" className="btn btn-sm btn-icon">›</Link>
        : <span className="btn btn-sm btn-icon pointer-events-none opacity-40" aria-hidden="true">›</span>}
    </div>
  );

  return (
    <div className="space-y-5 lg:relative lg:left-1/2 lg:w-[min(1120px,calc(100vw-3rem))] lg:-translate-x-1/2 lg:space-y-6">
      {!!own && <h1 className="sr-only">Team claims</h1>}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        {own ? <ClaimsSwitch team /> : <h1 className="title">Team claims</h1>}
        {weekSwitch}
      </div>

      {!admin && <p className="note">Names, PDFs and Mark paid for the team need one setting in Vercel: SUPABASE_SECRET_KEY (the same one Team uses).</p>}
      {error && <p className="error">Couldn&apos;t load the team&apos;s claims: {error.message}</p>}

      {/* Phone: one big number. Bigger screens: four tiles. */}
      <div className="sm:hidden">
        <p className="eyebrow">{who ? `${who.name} · to pay` : "To pay this week"}</p>
        <p className="money mt-0.5 text-[34px] leading-none">{money(who ? who.toPay : toPay)}</p>
        <p className="muted mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
          {who ? `${who.claims.length} claim${who.claims.length === 1 ? "" : "s"}${who.company ? ` · ${who.company}` : ""}`
            : `${unpaid.length} claim${unpaid.length === 1 ? "" : "s"} to pay · ${people.length} contractor${people.length === 1 ? "" : "s"}`}
          {!who && paidCount > 0 && <PaidPill text={`${paidCount} paid`} />}
        </p>
      </div>
      <div className="hidden gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <div className="card px-5 py-4"><p className="eyebrow">To pay this week</p><p className="money mt-1 text-[30px] leading-none">{money(toPay)}</p><p className="muted mt-1">ex GST</p></div>
        <div className="card px-5 py-4"><p className="eyebrow">Claims</p><p className="money mt-1 text-[30px] leading-none">{claims.length}</p><p className="muted mt-1">{paidCount ? `${paidCount} already paid` : "none paid yet"}</p></div>
        <div className="card px-5 py-4"><p className="eyebrow">Contractors</p><p className="money mt-1 text-[30px] leading-none">{people.length}</p><p className="muted mt-1">claimed this week</p></div>
        <Link href="/team" className="card px-5 py-4 transition hover:ring-2 hover:ring-amber-200"><p className="eyebrow">Queried legs</p><p className={`money mt-1 text-[30px] leading-none ${queriedCount ? "text-amber-700" : ""}`}>{queriedCount}</p><p className="muted mt-1">{queriedCount ? "waiting on Team" : "nothing to check"}</p></Link>
      </div>

      {people.length > 0 && (
        <div className="flex items-center gap-3">
          <PersonPicker week={monday} who={who?.id ?? ""} people={people.map(p => ({ id: p.id, name: p.name }))} />
          {!who && <p className="muted ml-auto hidden lg:block">Tap an amount to open that claim&apos;s PDF</p>}
        </div>
      )}

      {people.length === 0 ? (
        <div className="card px-6 py-10 text-center">
          <p className="subtitle">No claims this week</p>
          <p className="muted mx-auto mt-1.5 max-w-xs">When your contractors make claims for {label}, they show up here. Use ‹ to look at an earlier week.</p>
        </div>
      ) : who ? (
        /* One contractor: their claims day by day. */
        <>
          <div className="hidden items-center gap-3 sm:flex">
            <Avatar p={who} size={44} />
            <div className="min-w-0 flex-1"><h2 className="subtitle">{who.name}</h2><p className="muted">{[who.company, `${who.claims.length} claim${who.claims.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</p></div>
            {who.queried > 0 && <QueryPill n={who.queried} />}
          </div>
          <ul className="card divide-y divide-line/70 overflow-hidden">
            {who.claims.map(c => (
              <li key={c.id} className="px-5 py-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[16px] font-semibold tracking-[-0.01em]">{dayLabel(c.work_date, { weekday: "short", day: "numeric", month: "short" })}</div>
                    <div className="muted mt-0.5 truncate">{(c.result?.stops ?? []).map(s => s.suburb).join(" · ") || "No legs over the free time"}</div>
                  </div>
                  <div className="money text-[19px]">{money(c.amount_cents)}</div>
                </div>
                {(queried.get(c.id) ?? 0) > 0 && (
                  <Link href="/team" className="mt-2 block rounded-xl bg-amber-50 px-3 py-2 text-[13px] leading-snug text-amber-800 ring-1 ring-amber-200">
                    <b>Leg queried.</b> Check it on Team before paying →
                  </Link>
                )}
                <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
                  {c.paid_at && <span className="mr-auto"><PaidPill text={`Paid ${paidDay(c.paid_at)}`} /></span>}
                  <a href={pdfLink([c.id])} target="_blank" rel="noopener" className="btn btn-sm"><FileIcon /> Open PDF</a>
                  {c.paid_at
                    ? <PaidButton team ids={[c.id]} paid={false} label="Not paid" small />
                    : <PaidButton team ids={[c.id]} paid label={<><Tick /> Paid</>} small />}
                </div>
              </li>
            ))}
            <li className="bg-[#f4f6fa]/50 px-5 py-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="eyebrow">{who.unpaid.length ? `To pay · ${who.unpaid.length} claim${who.unpaid.length === 1 ? "" : "s"}` : "All paid"}</span>
                <span className="money text-[22px]">{money(who.toPay)}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                {who.unpaid.length > 1 && <PaidButton team ids={who.unpaid} paid label={<><Tick /> Mark all paid</>} small
                  confirmText={`Mark ${who.name}'s ${who.unpaid.length} claims for ${label} as paid (${money(who.toPay)})?`} />}
                {who.claims.length > 1 && <SendPdf url={pdfLink(who.claims.map(c => c.id))} fileName={weekPdfName(monday).replace("Claims", `Claims_${initials(who.name)}`)} label="All as one PDF" primary />}
              </div>
            </li>
          </ul>
          <Link href={go(monday)} className="back">← All contractors</Link>
        </>
      ) : (
        <>
          {/* Computers: one row per contractor, one column per day. */}
          <div className="card hidden overflow-hidden lg:block">
            <table className="w-full border-collapse text-[15px]">
              <thead>
                <tr className="border-b border-line/80">
                  <th className="eyebrow px-5 py-3 text-left">Contractor</th>
                  {cols.map(d => <th key={d} className="eyebrow px-2 py-3 text-center">{dayLabel(d, { weekday: "short" })} <span className="font-medium tracking-normal normal-case">{dayLabel(d, { day: "numeric", month: "short" })}</span></th>)}
                  <th className="eyebrow px-4 py-3 text-right">Week</th>
                  <th className="eyebrow px-4 py-3 text-right">Status</th>
                  <th className="w-[140px]"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {people.map(p => {
                  const allPaid = p.unpaid.length === 0;
                  return (
                    <tr key={p.id}>
                      <td className="px-5 py-3">
                        <Link href={go(monday, p.id)} className="group flex items-center gap-3">
                          <Avatar p={p} size={34} />
                          <div className="min-w-0"><div className="font-semibold tracking-[-0.01em] group-hover:text-accent">{p.name}</div>{p.company && <div className="text-[13px] text-ink-soft">{p.company}</div>}</div>
                        </Link>
                      </td>
                      {cols.map(d => {
                        const day = p.claims.filter(c => c.work_date === d);
                        if (!day.length) return <td key={d} className="px-2 py-3 text-center text-ink-soft/40">–</td>;
                        const sum = day.reduce((s, c) => s + c.amount_cents, 0);
                        const q = day.some(c => queried.has(c.id)), paid = day.every(c => c.paid_at);
                        return (
                          <td key={d} className="px-1.5 py-2.5 text-center">
                            <a href={pdfLink(day.map(c => c.id))} target="_blank" rel="noopener" title={q ? "A leg on this claim is queried" : "Open PDF"}
                              className={`money inline-flex min-w-[60px] items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[15px] transition ${q ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:ring-amber-400" : paid ? "text-ink-soft hover:text-accent" : "bg-white/70 ring-1 ring-line hover:text-accent hover:ring-accent"}`}>
                              {money(sum)}{q && <span className="text-[10px]" aria-hidden="true">●</span>}
                            </a>
                          </td>
                        );
                      })}
                      <td className="money px-4 py-3 text-right text-[18px]">{money(p.total)}</td>
                      <td className="px-4 py-3 text-right">{p.queried ? <QueryPill n={p.queried} /> : allPaid ? <PaidPill /> : <span className="text-[13px] font-medium whitespace-nowrap text-ink-soft">{p.unpaid.length < p.claims.length ? `${money(p.toPay)} to pay` : "To be paid"}</span>}</td>
                      <td className="pr-4 text-right whitespace-nowrap">
                        <a href={pdfLink(p.claims.map(c => c.id))} target="_blank" rel="noopener" className="btn btn-sm"><FileIcon /> PDF</a>
                        {!allPaid && <> <PaidButton team ids={p.unpaid} paid label={<Tick />} small className="btn-icon" confirmText={`Mark ${p.name}'s ${p.unpaid.length === 1 ? "claim" : `${p.unpaid.length} claims`} for ${label} as paid (${money(p.toPay)})?`} /></>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-line bg-[#f4f6fa]/50">
                  <td className="eyebrow px-5 py-3.5">Day totals</td>
                  {cols.map(d => <td key={d} className="money px-2 py-3.5 text-center text-[15px]">{money(claims.filter(c => c.work_date === d).reduce((s, c) => s + c.amount_cents, 0))}</td>)}
                  <td className="money px-4 py-3.5 text-right text-[20px] text-accent">{money(total)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Phones and tablets: one line per contractor, tap for their claims. */}
          <ul className="card divide-y divide-line/70 overflow-hidden lg:hidden">
            {people.map(p => (
              <li key={p.id} className={p.unpaid.length === 0 ? "opacity-60" : ""}>
                <Link href={go(monday, p.id)} className="group flex items-center gap-3 px-4 py-3.5">
                  <Avatar p={p} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[16px] font-semibold tracking-[-0.01em] group-hover:text-accent">{p.name}</div>
                    <div className="muted truncate">{[p.company, `${p.claims.length} claim${p.claims.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</div>
                    {(p.queried > 0 || p.unpaid.length === 0) && <div className="mt-1">{p.queried > 0
                      ? <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[12px] font-semibold text-amber-800 ring-1 ring-amber-200">{p.queried} leg{p.queried > 1 ? "s" : ""} queried</span>
                      : <PaidPill />}</div>}
                  </div>
                  <div className="money text-[19px]">{money(p.unpaid.length ? p.toPay : p.total)}</div>
                  <svg width="16" height="16" viewBox="0 0 16 16" className="shrink-0 text-ink-soft/60" aria-hidden="true"><path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </Link>
              </li>
            ))}
          </ul>

          {/* The week's buttons, for every screen size. */}
          <div className="card px-5 py-4 lg:flex lg:items-center lg:gap-4">
            <div className="flex items-baseline justify-between gap-3 lg:block">
              <span className="eyebrow">{unpaid.length ? `Still to pay · ${unpaid.length} claim${unpaid.length === 1 ? "" : "s"}` : "Week all paid"}</span>
              <span className="money text-[22px] lg:ml-3">{money(toPay)}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2 lg:mt-0 lg:ml-auto">
              {unpaid.length > 0 && <PaidButton team ids={unpaid} paid label={<><Tick /> Mark week paid</>} small
                confirmText={`Mark all ${unpaid.length} unpaid claim${unpaid.length === 1 ? "" : "s"} for ${label} as paid (${money(toPay)})? Contractors see them move to Paid claims.`} />}
              <SendPdf url={pdfLink((unpaid.length ? unpaid : claims.map(c => c.id)))} fileName={weekPdfName(monday)} label={unpaid.length && paidCount ? "Unpaid as one PDF" : "Week as one PDF"} primary />
            </div>
          </div>
          <p className="text-center text-[13px] text-ink-soft">Claims are still emailed to the office as they come in. This screen is for checking and ticking them off.</p>
        </>
      )}
    </div>
  );
}
