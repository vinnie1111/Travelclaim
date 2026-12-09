import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Job, Route } from "./engine";

// Claude Sonnet reads run sheet screenshots and estimates unknown routes.
const MODEL = "claude-sonnet-5-5";
const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment

const JobSchema = z.object({
  row: z.number().int().optional(), jobNo: z.string(), builder: z.string(), address: z.string(), suburb: z.string(), product: z.string(),
  direction: z.enum(["install", "dismantle"]), rectification: z.boolean(),
});
const SheetSchema = z.object({
  date: z.string(), jobs: z.array(JobSchema),
  /** How well the picture could be read: photos can be blurry, angled or have glare. */
  quality: z.enum(["clear", "some_unclear", "unreadable"]).default("clear"),
  /** Short tip for a retake when quality isn't clear, e.g. "Glare covers rows 3 and 4." */
  problem: z.string().default(""),
});
export type RunSheet = z.infer<typeof SheetSchema>;

const str = { type: "string" } as const;
const SHEET_JSON_SCHEMA = {
  type: "object", additionalProperties: false, required: ["quality", "problem", "date", "jobs"],
  properties: {
    quality: { type: "string", enum: ["clear", "some_unclear", "unreadable"] },
    problem: str,
    date: { type: "string", description: "YYYY-MM-DD, or empty if no date is shown" },
    jobs: {
      type: "array",
      items: {
        type: "object", additionalProperties: false,
        required: ["row", "jobNo", "builder", "address", "suburb", "product", "direction", "rectification"],
        properties: {
          row: { type: "integer" }, jobNo: str, builder: str, address: str, suburb: str, product: str,
          direction: { type: "string", enum: ["install", "dismantle"] }, rectification: { type: "boolean" },
        },
      },
    },
  },
};

const SOURCE_TEXT = {
  screenshot: "This is a screenshot of a scaffolding company's run sheet for one truck and one day, in Victoria, Australia.",
  photo: `This is a phone PHOTO of a scaffolding company's run sheet for one truck and one day, in Victoria, Australia.
Usually it is the run sheet web page shown on another screen (an iPad, tablet or computer monitor); sometimes a printed page.
Expect the picture to be tilted, rotated or in perspective, with screen moire patterns, glare or reflections, uneven brightness, blur, or the screen's edge and bezel in view (or a printed page that is curved, folded or shadowed).
Read through those problems: work out the rows from the layout, and only fill in what you can actually read.
Ignore anything outside the run sheet (bezel, desk, keyboard, hands, reflections, other windows or browser tabs).`,
};

const SHEET_PROMPT = `{SOURCE}
First judge how readable it is:
- quality: "clear" if every job row can be read; "some_unclear" if at least one row is readable but some job numbers, addresses or product arrows are too blurry, dark, cut off or covered by glare to be sure of; "unreadable" if it isn't a run sheet, or no job row can be read with confidence.
- problem: when quality isn't "clear", one short sentence a truck driver can act on to retake it (e.g. "Glare covers rows 3 and 4.", "Too blurry to read the job numbers.", "The bottom of the page is cut off.", "This doesn't look like a run sheet."). Otherwise an empty string.
Then read every job row in the order shown, top to bottom, and return:
- date: the run sheet day as YYYY-MM-DD. If the year isn't shown, use the latest such date that is not after today ({TODAY}). If no date is visible (e.g. a screenshot of the bottom of a long list), return an empty string. Never guess a date.
- for each job:
  - row: the row number shown on the left of the job (e.g. 3 for "#3"), or 0 if no number is shown.
  - jobNo: the job number exactly as shown (e.g. PFVK0114300006), not the #quote line under it.
  - builder: short builder name, without "Pty Ltd" or "(VIC)" (e.g. Carlisle Homes).
  - address: short site address: lot, street number, street with abbreviated type (Rd, St, Dr, Cl, Cres, Ave), suburb. No state or postcode. Do not include the italic task line (e.g. "LWDP - TFGR", "Internal Window Rail", "Unit 1 TFGR"). Example: "Lot 10137, 2 Craigavon Dr, Werribee".
  - suburb: the suburb only.
  - product: the product code (e.g. HOP, FEPS, IGRS).
  - direction: "install" if the arrow next to the product points up, "dismantle" if it points down.
  - rectification: true only if the row says "job rectification" or "photo rectification". Jobs marked Job Not Ready and CUS jobs are normal jobs (false).
Skip any row cut off at the top or bottom edge whose job number can't be seen.
If something can't be read, use an empty string. Never guess a job number, address or date: a wrong one is worse than a blank.`;

export type SheetSource = keyof typeof SOURCE_TEXT;

async function ask(content: Anthropic.Beta.BetaContentBlockParam[], schema: { [key: string]: unknown }, maxTokens = 8000, effort: "medium" | "high" = "medium") {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort, format: { type: "json_schema", schema } },
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude declined to read this image.");
  if (res.stop_reason === "max_tokens") throw new Error("The answer was cut off. Try again.");
  const text = res.content.flatMap(b => (b.type === "text" ? [b.text] : [])).join("");
  return JSON.parse(text);
}

export async function readRunSheet(
  imageBase64: string, mediaType: "image/png" | "image/jpeg" | "image/webp", source: SheetSource = "screenshot",
): Promise<RunSheet> {
  const out = await ask(
    [
      { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
      { type: "text", text: SHEET_PROMPT.replace("{SOURCE}", SOURCE_TEXT[source]).replace("{TODAY}", new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" })) },
    ],
    SHEET_JSON_SCHEMA,
    8000,
    source === "photo" ? "high" : "medium", // photos are harder to read: let Claude look more carefully
  );
  const sheet = SheetSchema.parse(out);
  sheet.jobs = sheet.jobs.map(j => ({ ...j, builder: j.builder.replace(/\s*(Pty\.? Ltd\.?|\(VIC\))\s*/gi, " ").trim() })) as Job[];
  return sheet;
}

const LEGS_SCHEMA = {
  type: "object", additionalProperties: false, required: ["legs"],
  properties: {
    legs: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["km", "peakMins"], properties: { km: { type: "integer" }, peakMins: { type: "integer" } } },
    },
  },
};

/** Estimate km and PEAK-traffic minutes for legs that have no saved route, calibrated to the company's saved routes. */
export async function estimateLegs(
  legs: { from: string; to: string; fromAddress: string; toAddress: string }[],
  known: Route[],
): Promise<{ km: number; peakMins: number }[]> {
  const refs = known.map(r => `${r.from} ${r.twoWay ? "<>" : ">"} ${r.to}: ${r.km} km, ${r.peakMins} min`).join("\n");
  const out = await ask(
    [{
      type: "text",
      text: `Estimate driving distance and PEAK-traffic driving time for a scaffold delivery truck in Victoria, Australia.
Peak means a normal weekday: legs leaving a yard or going job to job are driven in the morning peak (about 7 to 9 AM); legs returning to a yard are driven in the evening peak (about 4 to 6 PM). Use the usual fastest route (freeways where sensible).
Calibrate to these accepted peak values:
${refs}

Legs:
${legs.map((l, i) => `${i + 1}. From ${l.fromAddress} to ${l.toAddress}`).join("\n")}

Return one entry per leg, in the same order, with whole numbers.`,
    }],
    LEGS_SCHEMA,
    4000,
  );
  return z.object({ legs: z.array(z.object({ km: z.number(), peakMins: z.number() })) }).parse(out).legs;
}
