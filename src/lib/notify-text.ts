/** The wording of the "a subbie needs you" emails. Kept apart from sending so it can be tested. */

export type RequestNote =
  | { kind: "join"; name: string; email: string }
  | { kind: "query"; name: string; day: string; leg: string; legMins: number; extraMins: number; moreDollars: string | null; reason: string };

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

export function requestEmail(n: RequestNote, teamUrl: string): { subject: string; text: string; html: string } {
  const name = oneLine(n.name) || "A subbie";
  let subject: string, intro: string, rows: [string, string][], ask: string;
  if (n.kind === "join") {
    subject = `New join request: ${name}`;
    intro = `${name} used your team's join link and is waiting for you to approve them.`;
    rows = [["Name", name], ["Email", n.email]];
    ask = "Approve the people you know. Reject deletes their login.";
  } else {
    subject = `Leg query from ${name}: +${n.extraMins} min`;
    intro = `${name} has queried a leg on their claim and sent a proof picture.`;
    rows = [
      ["Day", n.day],
      ["Leg", oneLine(n.leg)],
      ["Saved time", `${n.legMins} min`],
      ["Asks for", `+${n.extraMins} min` + (n.moreDollars ? ` (${n.moreDollars} more)` : " (still under the free minutes)")],
      ["Reason", oneLine(n.reason)],
    ];
    ask = "Check the picture, then approve or decline.";
  }
  const footer = "You get these emails because you're a team admin on TravelClaim. You can turn them off on the Team page.";
  const text = [intro, "", ...rows.map(([k, v]) => `${k}: ${v}`), "", ask, `Open the Team page: ${teamUrl}`, "", "--", footer].join("\n");

  const html = `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f3f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;border:1px solid #e3e8f0">
<tr><td style="padding:24px 24px 8px"><p style="margin:0;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#1f48d6">TravelClaim</p>
<h1 style="margin:10px 0 0;font-size:22px;line-height:1.25;font-weight:800">${esc(subject)}</h1>
<p style="margin:10px 0 0;font-size:15px;line-height:1.5;color:#334155">${esc(intro)}</p></td></tr>
<tr><td style="padding:12px 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.45">
${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#64748b;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;font-weight:600">${esc(v)}</td></tr>`).join("\n")}
</table></td></tr>
<tr><td style="padding:8px 24px 24px"><p style="margin:0 0 14px;font-size:15px;color:#334155">${esc(ask)}</p>
<a href="${esc(teamUrl)}" style="display:inline-block;background:#1f48d6;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 22px;border-radius:999px">Open the Team page</a></td></tr>
</table>
<p style="max-width:520px;margin:14px auto 0;font-size:12px;line-height:1.5;color:#64748b">${esc(footer)}</p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}
