import { revalidatePath } from "next/cache";
import { apiContext, fail, sendToFor } from "@/lib/data";
import { claimsPdf } from "@/lib/claim-pdfs";
import { emailReady, looksLikeEmail, sendMail } from "@/lib/email";
import { dollars } from "@/lib/engine";

export const maxDuration = 60;

const nice = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/**
 * Email saved claims (one, or a page as one PDF) to the person's usual "send claims to" address,
 * with a copy to them. Replies go to the subbie, not to TravelClaim.
 */
export async function POST(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  if (!emailReady()) return fail("Emailing isn't switched on yet.");
  const body = await req.json().catch(() => ({})) as { ids?: string[] };
  const ids = (body.ids ?? []).filter(x => typeof x === "string").slice(0, 31);
  if (!ids.length) return fail("No claims picked.");
  const to = sendToFor(ctx.profile, ctx.company);
  if (!to || !looksLikeEmail(to)) return fail("Add the email your claims go to on your Profile first.");

  const pdf = await claimsPdf(ctx.supabase, ids);
  if (!pdf) return fail("Claim not found.", 404);
  const p = ctx.profile, total = pdf.claims.reduce((s, c) => s + c.amount_cents, 0);
  const who = p.full_name || p.form_name; // shows as "Sam Taylor via TravelClaim"
  const one = pdf.claims.length === 1;
  const subject = one
    ? `Travel claim ${nice(pdf.claims[0].work_date)}, ${dollars(total)}${p.contractor_company ? ` (${p.contractor_company})` : ""}`
    : `Travel claims ${nice(pdf.claims[0].work_date)} to ${nice(pdf.claims[pdf.claims.length - 1].work_date)}, ${dollars(total)}${p.contractor_company ? ` (${p.contractor_company})` : ""}`;
  const lines = pdf.claims.map(c => `  ${nice(c.work_date)}   ${dollars(c.amount_cents)}`).join("\n");
  const text = `Hi,\n\nPlease find attached my travel claim${one ? "" : "s"}.\n\n${lines}\n  ${"Total".padEnd(nice(pdf.claims[0].work_date).length)}   ${dollars(total)} (ex GST)\n\nThanks,\n${p.full_name || p.form_name}${p.contractor_company ? `\n${p.contractor_company}` : ""}\n`;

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
