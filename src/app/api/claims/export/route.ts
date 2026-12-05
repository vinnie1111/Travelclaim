import { PDFDocument } from "pdf-lib";
import { apiContext, fail } from "@/lib/data";

// One PDF holding several saved claims (oldest first), for "Send all".
export async function GET(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 31);
  if (!ids.length) return fail("No claims picked.");
  const { data: claims } = await ctx.supabase.from("claims").select("id, work_date, pdf_path").in("id", ids).order("work_date");
  if (!claims?.length) return fail("Claims not found.", 404);
  const out = await PDFDocument.create();
  for (const c of claims) {
    if (!c.pdf_path) continue;
    const file = await ctx.supabase.storage.from("claims").download(c.pdf_path);
    if (!file.data) continue;
    const doc = await PDFDocument.load(new Uint8Array(await file.data.arrayBuffer()));
    (await out.copyPages(doc, doc.getPageIndices())).forEach(p => out.addPage(p));
  }
  const d = (iso: string) => iso.split("-").reverse().join("-");
  const first = claims[0].work_date, last = claims[claims.length - 1].work_date;
  const name = first === last ? `Travel_Claim_${d(first)}.pdf` : `Travel_Claims_${d(first)}_to_${d(last)}.pdf`;
  const bytes = await out.save({ useObjectStreams: true });
  // Merged PDFs are often over Vercel's 4.5 MB response limit, so store it and hand back a short-lived direct link.
  const path = `${ctx.user.id}/exports/${Date.now()}-${name}`;
  const up = await ctx.supabase.storage.from("claims").upload(path, bytes, { contentType: "application/pdf" });
  if (up.error) return fail("Couldn't make the combined PDF: " + up.error.message, 500);
  const { data } = await ctx.supabase.storage.from("claims").createSignedUrl(path, 600);
  if (!data?.signedUrl) return fail("Couldn't make the combined PDF.", 500);
  if (new URL(req.url).searchParams.get("link")) return Response.json({ url: data.signedUrl });
  return Response.redirect(data.signedUrl, 303);
}

