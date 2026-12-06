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
    return fail(readError(e), 502);
  }
  // A screenshot of the bottom of a long list has no date: the page joins it to the matching day.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sheet.date)) sheet.date = "";
  if (!sheet.jobs.length) return fail("Couldn't find any jobs on that screenshot.");
  const ext = type.split("/")[1];
  const screenshotPath = `${ctx.user.id}/${sheet.date || "undated"}-${Date.now()}.${ext}`;
  const up = await ctx.supabase.storage.from("run-sheets").upload(screenshotPath, bytes, { contentType: type });
  const { data: same } = sheet.date
    ? await ctx.supabase.from("claims").select("id").eq("user_id", ctx.user.id).eq("work_date", sheet.date)
    : { data: [] };
  // New legs (e.g. a new yard or suburb) are worked out straight away, so nobody sees an extra step.
  let added = 0;
  try { added = await fillMissingRoutes(ctx, sheet.jobs); }
  catch (e) { console.error("auto estimate failed", e); }
  return Response.json({ sheet, added, screenshotPath: up.error ? null : screenshotPath, existing: same?.length ?? 0 });
}

/** Plain-English reason the screenshot couldn't be read. */
function readError(e: unknown) {
  const status = (e as { status?: number })?.status;
  const msg = String((e as Error)?.message ?? "");
  if (status === 401 || status === 403) return "The app's Claude key isn't working. Tell Vinnie: check ANTHROPIC_API_KEY in Vercel.";
  if (/credit balance|billing|spend limit/i.test(msg)) return "The app has run out of Claude credit. Tell Vinnie to top up at console.anthropic.com.";
  if (status === 429 || status === 529 || (status ?? 0) >= 500) return "Claude is busy right now. Wait a minute and try again.";
  if (/image|media|dimension|too large/i.test(msg)) return "That picture couldn't be read. Take a normal screenshot of the run sheet page and try again.";
  return "Couldn't read that screenshot. Check it's the run sheet page with all jobs showing, and try again.";
}
