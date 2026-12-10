import { revalidatePath } from "next/cache";
import { apiContext, fail, sendToFor } from "@/lib/data";
import { claimsPdf } from "@/lib/claim-pdfs";
import { emailReady, looksLikeEmail, sendMail } from "@/lib/email";
import { dollars } from "@/lib/engine";

export const maxDuration = 60;

const nice = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(",", "");

/**
 * Email saved claims (one, or a page as one PDF) to the person's usual "send claims to" address,
 * with a copy to them. Replies go to the subbie, not to TravelClaim.
 */
export async function POST(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const body = await req.json().catch(() => ({})) as { ids?: string[] };
  const ids = (body.ids ?? []).filter(x => typeof x === "string").slice(0, 31);
  if (!ids.length) return fail("No claims picked.");
  // Demo: nothing is emailed. The claims are just marked Sent, so the visitor sees what happens.
  if (ctx.company.is_demo) {
    await ctx.supabase.from("claims").update({ sent_at: new Date().toISOString() }).in("id", ids).eq("user_id", ctx.user.id);
    revalidatePath("/", "layout");
    return Response.json({ ok: true, to: sendToFor(ctx.profile, ctx.company), demo: true });
  }
  if (!emailReady()) return fail("Emailing isn't switched on yet.");
  const to = sendToFor(ctx.profile, ctx.company);
  if (!to || !looksLikeEmail(to)) return fail("Add the email your claims go to on your Profile first.");

  const pdf = await claimsPdf(ctx.supabase, ids);
  if (!pdf) return fail("Claim not found.", 404);
  // A claim changed after it was sent goes out as a correction, so the office doesn't pay it twice.
  const { data: state } = await ctx.supabase.from("claims").select("*").in("id", pdf.claims.map(c => c.id));
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Melbourne" });
  const replaces = new Map<string, string>(); // claim id > date the earlier version was sent
  for (const r of state ?? []) if (r.sent_at && r.edited_at && r.edited_at > r.sent_at) replaces.set(r.id, day(r.sent_at));
  const p = ctx.profile, total = pdf.claims.reduce((s, c) => s + c.amount_cents, 0);
  const who = p.full_name || p.form_name; // shows as "Sam Taylor via TravelClaim"
  const one = pdf.claims.length === 1;
  const co = p.contractor_company ? ` (${p.contractor_company})` : "";
  const first = nice(pdf.claims[0].work_date), last = nice(pdf.claims[pdf.claims.length - 1].work_date);
  const fixed = replaces.size > 0;
  const subject = (one
    ? `${fixed ? "CORRECTED travel claim" : "Travel claim"}: ${first}, ${dollars(total)}${co}`
    : `Travel claims${fixed ? " (includes a correction)" : ""}: ${first} to ${last}, ${dollars(total)}${co}`);
  const lines = pdf.claims.map(c => `${nice(c.work_date)}: ${dollars(c.amount_cents)}${!one && replaces.has(c.id) ? ` (corrected, replaces the one sent ${replaces.get(c.id)})` : ""}`).join("\n");
  const intro = one && fixed
    ? `Please find attached my corrected travel claim. It replaces the one I sent on ${replaces.get(pdf.claims[0].id)}, so please use this one instead.`
    : `Please find attached my travel claim${one ? "" : "s"}.${fixed ? " Any marked corrected replace the version I sent earlier, so please use these instead." : ""}`;
  const text = `Hi,\n\n${intro}\n\n${lines}${one ? "" : `\nTotal: ${dollars(total)}`} (ex GST)\n\nThanks,\n${p.full_name || p.form_name}${p.contractor_company ? `\n${p.contractor_company}` : ""}\n`;

  const err = await sendMail({
    to, cc: ctx.user.email || undefined, replyTo: ctx.user.email || undefined, fromName: who || undefined,
    subject, text, attachments: [{ filename: pdf.name, content: pdf.bytes }],
  });
  if (err) return fail(err, 502);

  // Remember when it went, so the list can show "Sent". Skipped quietly until supabase/fix-08-send-to.sql is run.
  await ctx.supabase.from("claims").update({ sent_at: new Date().toISOString() }).in("id", pdf.claims.map(c => c.id)).eq("user_id", ctx.user.id);
  revalidatePath("/", "layout");
  return Response.json({ ok: true, to });
}
