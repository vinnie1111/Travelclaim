import { apiContext, fail } from "@/lib/data";
import { claimFileName } from "@/lib/pdf";
import { supabaseAdmin } from "@/lib/supabase/admin";

// Download a saved claim PDF: your own, or (for a team admin) one from your company. Row level security checks which.
// ?link=1 returns a short-lived direct link instead, so big files skip Vercel's 4.5 MB response limit.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const { id } = await params;
  const { data: claim } = await ctx.supabase.from("claims").select("work_date, pdf_path, user_id").eq("id", id).single();
  if (!claim?.pdf_path) return fail("Claim not found.", 404);
  // Someone else's claim only comes back for an admin of the same company. Their file sits in their own folder,
  // which only the server's secret key can open.
  const files = claim.user_id === ctx.user.id ? ctx.supabase : ctx.profile.role === "admin" ? supabaseAdmin() : null;
  if (!files) return fail("Opening the team's PDFs needs SUPABASE_SECRET_KEY in Vercel.", 500);
  if (new URL(req.url).searchParams.get("link")) {
    const { data } = await files.storage.from("claims").createSignedUrl(claim.pdf_path, 600);
    if (!data?.signedUrl) return fail("PDF not found.", 404);
    return Response.json({ url: data.signedUrl });
  }
  const file = await files.storage.from("claims").download(claim.pdf_path);
  if (!file.data) return fail("PDF not found.", 404);
  return new Response(file.data, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${claimFileName(claim.work_date)}"`,
      "cache-control": "private, no-store",
    },
  });
}
