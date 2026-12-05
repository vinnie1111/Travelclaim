import { apiContext, fail } from "@/lib/data";
import { readRunSheet } from "@/lib/runsheet";
import { fillMissingRoutes } from "@/lib/fill-routes";

export const maxDuration = 120;

// Upload a run sheet screenshot: Claude reads the jobs, the screenshot is kept with the claim.
export async function POST(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) return fail("No screenshot received.");
  const type = file.type === "image/jpeg" || file.type === "image/webp" ? file.type : "image/png";
  const bytes = Buffer.from(await file.arrayBuffer());
  let sheet;
  try {
    sheet = await readRunSheet(bytes.toString("base64"), type);
  } catch (e) {
    console.error("run sheet read failed", e);
    return fail("Couldn't read that screenshot. Check it's the run sheet page and try again.", 502);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sheet.date)) return fail("Couldn't find the date on that run sheet.");
  const ext = type.split("/")[1];
  const screenshotPath = `${ctx.user.id}/${sheet.date}-${Date.now()}.${ext}`;
  const up = await ctx.supabase.storage.from("run-sheets").upload(screenshotPath, bytes, { contentType: type });
  const { data: same } = await ctx.supabase.from("claims").select("id").eq("user_id", ctx.user.id).eq("work_date", sheet.date);
  // New legs (e.g. a new yard or suburb) are worked out straight away, so nobody sees an extra step.
  let added = 0;
  try { added = await fillMissingRoutes(ctx, sheet.jobs); }
  catch (e) { console.error("auto estimate failed", e); }
  return Response.json({ sheet, added, screenshotPath: up.error ? null : screenshotPath, existing: same?.length ?? 0 });
}
