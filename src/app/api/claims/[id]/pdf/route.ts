import { apiContext, fail } from "@/lib/data";
import { claimFileName } from "@/lib/pdf";

// Download a saved claim PDF (only your own: row level security checks it).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const { id } = await params;
  const { data: claim } = await ctx.supabase.from("claims").select("work_date, pdf_path").eq("id", id).single();
  if (!claim?.pdf_path) return fail("Claim not found.", 404);
  const file = await ctx.supabase.storage.from("claims").download(claim.pdf_path);
  if (!file.data) return fail("PDF not found.", 404);
  return new Response(file.data, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${claimFileName(claim.work_date)}"`,
      "cache-control": "private, no-store",
    },
  });
}
