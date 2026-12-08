import "server-only";
import { PDFDocument } from "pdf-lib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { claimFileName } from "./names";

export interface ClaimRow { id: string; work_date: string; pdf_path: string | null; amount_cents: number }

/**
 * Saved claim PDFs as one file (oldest first). One claim = its own PDF untouched; several = joined.
 * Row level security means only the signed-in person's own claims come back.
 */
export async function claimsPdf(supabase: SupabaseClient, ids: string[]) {
  const { data } = await supabase.from("claims").select("id, work_date, pdf_path, amount_cents").in("id", ids.slice(0, 31)).order("work_date");
  const claims = ((data ?? []) as ClaimRow[]).filter(c => c.pdf_path);
  if (!claims.length) return null;
  const files: Uint8Array[] = [];
  for (const c of claims) {
    const file = await supabase.storage.from("claims").download(c.pdf_path!);
    if (file.data) files.push(new Uint8Array(await file.data.arrayBuffer()));
  }
  if (!files.length) return null;
  const d = (iso: string) => iso.split("-").reverse().join("-");
  const first = claims[0].work_date, last = claims[claims.length - 1].work_date;
  const name = first === last ? claimFileName(first) : `Travel_Claims_${d(first)}_to_${d(last)}.pdf`;
  if (files.length === 1) return { claims, name, bytes: files[0] };
  const out = await PDFDocument.create();
  for (const f of files) {
    const doc = await PDFDocument.load(f);
    (await out.copyPages(doc, doc.getPageIndices())).forEach(p => out.addPage(p));
  }
  return { claims, name, bytes: await out.save({ useObjectStreams: true }) };
}
