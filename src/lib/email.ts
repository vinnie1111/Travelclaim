import "server-only";

/**
 * Emails go out through Resend (resend.com). Two Vercel settings switch it on:
 *   RESEND_API_KEY  the key from Resend > API Keys
 *   EMAIL_FROM      the sender, e.g. "TravelClaim <claims@yourdomain.com.au>" (the domain must be verified in Resend)
 * Without them the Send button works as before (phone share sheet).
 */
export const emailReady = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

export const looksLikeEmail = (s: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s);

export interface Mail {
  to: string; cc?: string; replyTo?: string; fromName?: string;
  subject: string; text: string; html?: string;
  attachments?: { filename: string; content: Uint8Array }[];
}

/** Sends one email. Returns an error message in plain words, or null when it went. */
export async function sendMail(m: Mail): Promise<string | null> {
  if (!emailReady()) return "Emailing isn't switched on yet.";
  let from = process.env.EMAIL_FROM!;
  // Show the subbie's name as the sender: "Vincent O'Brien via TravelClaim <claims@...>".
  const addr = from.match(/<([^>]+)>/)?.[1] ?? from;
  if (m.fromName) from = `${m.fromName.replace(/["<>]/g, "")} via TravelClaim <${addr}>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from, to: [m.to], cc: m.cc && m.cc.toLowerCase() !== m.to.toLowerCase() ? [m.cc] : undefined,
      reply_to: m.replyTo, subject: m.subject, text: m.text, html: m.html,
      attachments: m.attachments?.map(a => ({ filename: a.filename, content: Buffer.from(a.content).toString("base64") })),
    }),
  }).catch(() => null);
  if (!res) return "Couldn't reach the email service. Try again in a minute.";
  if (res.ok) return null;
  const body = await res.json().catch(() => ({})) as { message?: string };
  if (res.status === 401 || res.status === 403) {
    return /domain|verify|testing/i.test(body.message ?? "")
      ? "The email service can't send from that address yet: the domain needs verifying in Resend."
      : "The email key in Vercel isn't right (RESEND_API_KEY).";
  }
  if (res.status === 429) return "Too many emails at once. Wait a minute and try again.";
  return "Couldn't send the email: " + (body.message ?? `error ${res.status}`);
}
