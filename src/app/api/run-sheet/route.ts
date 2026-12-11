import { apiContext, fail } from "@/lib/data";
import { readRunSheet, type SheetSource } from "@/lib/runsheet";
import { fillMissingRoutes } from "@/lib/fill-routes";

export const maxDuration = 120;

// Upload a run sheet screenshot or phone photo: Claude reads the jobs, then the picture is dropped.
// It is never saved: only the date and job details (no contact names or phone numbers) go back to the page.
export async function POST(req: Request) {
  const ctx = await apiContext();
  if (!ctx) return fail("Please sign in again.", 401);
  // The demo never spends on Claude or map lookups: it has sample run sheets and every drive time saved already.
  if (ctx.company.is_demo) return fail("Uploads are switched off in the demo. Tap a sample run sheet instead.", 403);
  const form = await req.formData();
  const file = form.get("file");
  const source: SheetSource = form.get("source") === "photo" ? "photo" : "screenshot";
  const what = source === "photo" ? "photo" : "screenshot";
  if (!(file instanceof File)) return fail(`No ${what} received.`);
  const type = file.type === "image/jpeg" || file.type === "image/webp" ? file.type : "image/png";
  const bytes = Buffer.from(await file.arrayBuffer());
  let sheet;
  try {
    sheet = await readRunSheet(bytes.toString("base64"), type, source);
  } catch (e) {
    console.error("run sheet read failed", e);
    return fail(readError(e, source), 502);
  }
  // A screenshot of the bottom of a long list has no date: the page joins it to the matching day.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sheet.date)) sheet.date = "";
  if (!sheet.jobs.length || sheet.quality === "unreadable") return fail(retake(source, sheet.problem), 422);
  const { data: same } = sheet.date
    ? await ctx.supabase.from("claims").select("id").eq("user_id", ctx.user.id).eq("work_date", sheet.date)
    : { data: [] };
  // New legs (e.g. a new yard or suburb) are worked out straight away, so nobody sees an extra step.
  let added = 0;
  try { added = await fillMissingRoutes(ctx, sheet.jobs, sheet.date); }
  catch (e) { console.error("auto estimate failed", e); }
  // Some rows hard to read (glare, blur): the page asks the person to check the jobs or retake.
  const { quality, problem, ...rest } = sheet;
  const unclear = quality === "some_unclear" ? problem || "Some rows were hard to read." : "";
  return Response.json({ sheet: rest, added, screenshotPath: null, existing: same?.length ?? 0, unclear });
}

/** What to tell the person when nothing on the picture could be read. */
function retake(source: SheetSource, problem: string) {
  if (source === "screenshot") return `Couldn't find any jobs on that screenshot.${problem ? ` ${problem}` : ""} Check it's the run sheet page and try again.`;
  return `Couldn't read that photo.${problem ? ` ${problem}` : ""} Please take it again: hold the phone square to the screen, fill the frame with the jobs, tilt a little to dodge glare and hold steady.`;
}

/** Plain-English reason the screenshot couldn't be read. */
function readError(e: unknown, source: SheetSource) {
  const status = (e as { status?: number })?.status;
  const msg = String((e as Error)?.message ?? "");
  if (status === 401 || status === 403) return "The app's Claude key isn't working. Tell Vinnie: check ANTHROPIC_API_KEY in Vercel.";
  if (/credit balance|billing|spend limit/i.test(msg)) return "The app has run out of Claude credit. Tell Vinnie to top up at console.anthropic.com.";
  if (status === 429 || status === 529 || (status ?? 0) >= 500) return "Claude is busy right now. Wait a minute and try again.";
  if (source === "photo") {
    if (/image|media|dimension|too large/i.test(msg)) return "That photo couldn't be opened. Take it again with the phone's normal camera.";
    return "Couldn't read that photo. Take it again with all the jobs in the frame, no glare, and the phone held still.";
  }
  if (/image|media|dimension|too large/i.test(msg)) return "That picture couldn't be read. Take a normal screenshot of the run sheet page and try again.";
  return "Couldn't read that screenshot. Check it's the run sheet page with all jobs showing, and try again.";
}
