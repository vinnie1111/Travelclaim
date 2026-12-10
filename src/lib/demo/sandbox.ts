import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeClaim, type ClaimResult } from "../engine";
import { buildClaimPdf, claimFileName } from "../pdf";
import {
  addDays, CONTRACTORS, DEMO_COMPANY, DEMO_EMAIL_DOMAIN, DEMO_RULES, demoDays, demoRoutes, melbourneToday, mondayOf, PEOPLE,
} from "./data";

/**
 * The "Try the demo" sandbox. Every visitor gets their own made-up company (companies.is_demo), so one visitor
 * can't change what the next one sees, and row level security keeps it apart from every real company.
 * Built and removed by the server with the secret key; needs supabase/fix-15-demo.sql.
 */

export const DEMO_HOURS = 24;          // a demo company is deleted after this long
const MAX_NEW_PER_HOUR = 40;           // stops anyone making thousands of demo logins
const ASSETS = path.join(process.cwd(), "assets", "demo");

type Admin = SupabaseClient;

export type StartResult = { ok: true; companyId: string; officeEmail: string } | { ok: false; error: string };

/** Make a fresh demo company with its people, drive times, four weeks of claims and two leg queries. */
export async function createSandbox(admin: Admin): Promise<StartResult> {
  await cleanupSandboxes(admin).catch(e => console.error("demo cleanup failed", e));

  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { count, error: countErr } = await admin.from("companies").select("id", { count: "exact", head: true }).eq("is_demo", true).gte("created_at", hourAgo);
  if (countErr) return { ok: false, error: "The demo needs one database step first (supabase/fix-15-demo.sql)." };
  if ((count ?? 0) >= MAX_NEW_PER_HOUR) return { ok: false, error: "Lots of people are trying the demo right now. Please try again in a few minutes." };

  const tag = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const { data: company, error: cErr } = await admin.from("companies").insert({
    slug: `demo-${tag}`, name: DEMO_COMPANY, rules: DEMO_RULES, is_demo: true, join_code: null,
    claims_email: "accounts@demo-scaffolding.example",
  }).select("id").single();
  if (cErr || !company) {
    console.error("demo company insert failed", cErr);
    return { ok: false, error: "Couldn't set up the demo. Please try again in a minute." };
  }
  const companyId = company.id as string;
  const ids: Record<string, string> = {};
  try {
    await makePeople(admin, companyId, tag, ids);
    await seed(admin, companyId, ids);
    return { ok: true, companyId, officeEmail: emailFor("office", tag) };
  } catch (e) {
    console.error("demo seed failed", e);
    // Remove every login made for this demo, wherever it ended up, then the company.
    await Promise.all(Object.values(ids).map(id => removeLogin(admin, id))).catch(() => {});
    await deleteSandbox(admin, companyId).catch(() => {});
    return { ok: false, error: "Couldn't set up the demo. Please try again in a minute." };
  }
}

const emailFor = (key: string, tag: string) => {
  const p = PEOPLE.find(x => x.key === key)!;
  return `${p.full_name.toLowerCase().replace(/[^a-z]+/g, ".")}+${tag}@${DEMO_EMAIL_DOMAIN}`;
};

/** The office login and the four contractors. No passwords: the visitor is signed in with one-time server links. */
async function makePeople(admin: Admin, companyId: string, tag: string, ids: Record<string, string>) {
  // demo_company tells the database (fix-15) to file the login straight into this demo company.
  await Promise.all(PEOPLE.map(async p => {
    const { data, error } = await admin.auth.admin.createUser({
      email: emailFor(p.key, tag), email_confirm: true,
      app_metadata: { demo_company: companyId, demo_role: p.role, demo: true },
      user_metadata: { demo_company: companyId, demo_role: p.role, password_set: true, demo: true, notify_requests: false },
    });
    if (error || !data.user) throw new Error("createUser: " + error?.message);
    ids[p.key] = data.user.id;
  }));
  // Signatures (made-up, in a handwriting font) so the claim PDFs look finished.
  await Promise.all(CONTRACTORS.map(async c => {
    const png = await fs.readFile(path.join(ASSETS, `sig-${c.key}.png`));
    const sigPath = `${ids[c.key]}/signature.png`;
    const up = await admin.storage.from("signatures").upload(sigPath, png, { contentType: "image/png", upsert: true });
    if (up.error) throw new Error("signature: " + up.error.message);
    const { error } = await admin.from("profiles").update({
      full_name: c.full_name, form_name: c.form_name, contractor_company: c.business, sales_manager: "",
      yard_suburb: c.yard_suburb, yard_address: c.yard_address, signature_path: sigPath, status: "active",
    }).eq("id", ids[c.key]).eq("company_id", companyId);
    if (error) throw new Error("profile: " + error.message);
  }));
  const p = PEOPLE[0];
  const { error } = await admin.from("profiles").update({ full_name: p.full_name, form_name: p.form_name, contractor_company: p.business, status: "active" })
    .eq("id", ids.office).eq("company_id", companyId);
  if (error) throw new Error("office profile: " + error.message);
  // The trigger (fix-15) put each login straight into this demo company. Check, so a demo login can never sit in a real one.
  const { data: rows } = await admin.from("profiles").select("id, company_id").in("id", Object.values(ids));
  if ((rows ?? []).length !== PEOPLE.length || rows!.some(r => r.company_id !== companyId)) throw new Error("demo logins not in the demo company");
}

/** Evening of a day, Melbourne time (about 6 pm), as a timestamp. */
const evening = (iso: string) => `${iso}T07:30:00Z`;

/** Drive times, four weeks of claims (with PDFs), what's paid and sent, and two leg queries. */
async function seed(admin: Admin, companyId: string, ids: Record<string, string>) {
  const routes = demoRoutes();
  const { error: rErr } = await admin.from("routes").insert(routes.map(r => ({
    company_id: companyId, from_place: r.from, to_place: r.to, km: r.km, peak_mins: r.peakMins, two_way: r.twoWay, source: "saved", created_by: ids.office,
  })));
  if (rErr) throw new Error("routes: " + rErr.message);

  const today = melbourneToday();
  const thisWeek = mondayOf(today), lastWeek = addDays(thisWeek, -7);
  const sigs = Object.fromEntries(await Promise.all(CONTRACTORS.map(async c => [c.key, new Uint8Array(await fs.readFile(path.join(ASSETS, `sig-${c.key}.png`)))])));
  const days = demoDays(today);
  const latest = days.reduce((m, d) => (d.date > m ? d.date : m), "");

  type Row = Record<string, unknown> & { work_date: string; user_id: string; result: ClaimResult };
  const rows: Row[] = [];
  await pool(days, 8, async d => {
    const c = CONTRACTORS.find(x => x.key === d.person)!;
    const claim = computeClaim(d.jobs, { suburb: c.yard_suburb, address: c.yard_address }, routes, DEMO_RULES);
    if (!claim.legs.length || claim.missing.length) return;
    const pdf = await buildClaimPdf({
      date: d.date, claim, rules: DEMO_RULES, companyName: DEMO_COMPANY, signaturePng: sigs[c.key],
      profile: { formName: c.form_name, company: c.business, salesManager: "", fullName: c.full_name, yardAddress: c.yard_address },
    });
    const pdfPath = `${ids[c.key]}/${d.date}-${claimFileName(d.date)}`;
    const up = await admin.storage.from("claims").upload(pdfPath, pdf, { contentType: "application/pdf", upsert: true });
    if (up.error) throw new Error("pdf: " + up.error.message);
    // Older weeks are paid (on the Friday after), last week's are sent and waiting, this week's are mostly sent.
    const paid = d.date < lastWeek ? evening(addDays(mondayOf(d.date), 11)) : null;
    const sent = d.date === latest ? null : evening(addDays(d.date, 1) > today ? d.date : addDays(d.date, 1));
    rows.push({
      company_id: companyId, user_id: ids[c.key], work_date: d.date, jobs: d.jobs, result: claim, rules: DEMO_RULES,
      amount_cents: claim.amountCents, pdf_path: pdfPath, paid_at: paid, sent_at: sent ?? (paid ? evening(d.date) : null),
      created_at: evening(d.date),
    });
  });
  rows.sort((a, b) => a.work_date.localeCompare(b.work_date));
  const { data: saved, error: clErr } = await admin.from("claims").insert(rows).select("id, user_id, work_date, result, paid_at");
  if (clErr || !saved) throw new Error("claims: " + clErr?.message);

  // Leg queries: one waiting for the office (this week, Dan), one already approved (last week, Priya).
  const pickLeg = (who: string, from: string, to: string) => {
    const options = saved.filter(s => s.user_id === ids[who] && s.work_date >= from && s.work_date < to && !s.paid_at).reverse();
    for (const s of options) {
      const legs = (s.result as ClaimResult).legs;
      const i = legs.findIndex(l => (l.mins ?? 0) > 30);
      if (i >= 0) return { claim: s, i, leg: legs[i] };
    }
    return null;
  };
  const proof = await fs.readFile(path.join(ASSETS, "proof-traffic.jpg"));
  const queries = [
    { who: "dan", pick: pickLeg("dan", lastWeek, today), extra: 38, reason: "Crash on the freeway, two lanes closed. Sat in it for about 40 minutes. Map screenshot attached.", status: "pending" },
    { who: "priya", pick: pickLeg("priya", lastWeek, thisWeek), extra: 25, reason: "Road closed for a water main burst, police detour through the estate.", status: "approved" },
  ];
  for (const q of queries) {
    if (!q.pick) continue;
    const proofPath = `${ids[q.who]}/${q.pick.claim.id}-proof.jpg`;
    const up = await admin.storage.from("query-proof").upload(proofPath, proof, { contentType: "image/jpeg", upsert: true });
    if (up.error) throw new Error("proof: " + up.error.message);
    const { error } = await admin.from("leg_queries").insert({
      company_id: companyId, claim_id: q.pick.claim.id, user_id: ids[q.who], leg_index: q.pick.i, leg_label: q.pick.leg.label,
      leg_mins: q.pick.leg.mins ?? 0, extra_mins: q.extra, reason: q.reason, proof_path: proofPath, status: q.status,
      ...(q.status === "approved" ? { decided_by: ids.office, decided_at: evening(addDays(q.pick.claim.work_date, 2)), admin_note: "Checked the traffic report. Approved." } : {}),
      created_at: evening(addDays(q.pick.claim.work_date, 1) > today ? q.pick.claim.work_date : addDays(q.pick.claim.work_date, 1)),
    });
    if (error) throw new Error("query: " + error.message);
  }
}

/** Run `fn` over `items`, `n` at a time. */
async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

/** Every file under a folder in a bucket (one level of sub-folders is enough for demo files). */
async function files(admin: Admin, bucket: string, folder: string) {
  const { data } = await admin.storage.from(bucket).list(folder, { limit: 1000 });
  return (data ?? []).filter(f => f.id).map(f => `${folder}/${f.name}`);
}

/** A demo login and every file under its folder. */
async function removeLogin(admin: Admin, id: string) {
  for (const bucket of ["claims", "signatures", "query-proof", "run-sheets"]) {
    const list = await files(admin, bucket, id);
    if (list.length) await admin.storage.from(bucket).remove(list);
  }
  await admin.auth.admin.deleteUser(id);
}

/** Remove a demo company completely: files, logins (their profiles, claims and queries go with them), routes, company. */
export async function deleteSandbox(admin: Admin, companyId: string) {
  const { data: co } = await admin.from("companies").select("id, is_demo").eq("id", companyId).maybeSingle();
  if (!co?.is_demo) return; // never touches a real company
  const { data: people } = await admin.from("profiles").select("id").eq("company_id", companyId);
  for (const p of people ?? []) await removeLogin(admin, p.id);
  await admin.from("routes").delete().eq("company_id", companyId);
  await admin.from("companies").delete().eq("id", companyId).eq("is_demo", true);
}

/** Delete demo companies older than DEMO_HOURS. Runs on every new demo and once a night. */
export async function cleanupSandboxes(admin: Admin) {
  const cutoff = new Date(Date.now() - DEMO_HOURS * 3600_000).toISOString();
  const { data } = await admin.from("companies").select("id").eq("is_demo", true).lt("created_at", cutoff).limit(20);
  for (const c of data ?? []) await deleteSandbox(admin, c.id);
  return data?.length ?? 0;
}
