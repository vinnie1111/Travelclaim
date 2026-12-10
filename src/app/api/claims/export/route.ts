import { apiContext, fail } from "@/lib/data";
import { claimsPdf } from "@/lib/claim-pdfs";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

// One PDF holding several saved claims (oldest first), for "Send all".
// Team admins can also join their team's claims (a week on the office screen), so they get a bigger limit.
export async function GET(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const office = ctx.profile.role === "admin";
  const max = office ? 150 : 31;
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, max);
  if (!ids.length) return fail("No claims picked.");
  const pdf = await claimsPdf(ctx.supabase, ids, { max, files: (office && supabaseAdmin()) || ctx.supabase });
  if (!pdf) return fail("Claims not found.", 404);
  // Merged PDFs are often over Vercel's 4.5 MB response limit, so store it and hand back a short-lived direct link.
  const path = `${ctx.user.id}/exports/${Date.now()}-${pdf.name}`;
  const up = await ctx.supabase.storage.from("claims").upload(path, pdf.bytes, { contentType: "application/pdf" });
  if (up.error) return fail("Couldn't make the combined PDF: " + up.error.message, 500);
  const { data } = await ctx.supabase.storage.from("claims").createSignedUrl(path, 600);
  if (!data?.signedUrl) return fail("Couldn't make the combined PDF.", 500);
  if (new URL(req.url).searchParams.get("link")) return Response.json({ url: data.signedUrl });
  return Response.redirect(data.signedUrl, 303);
}
