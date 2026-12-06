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
const SheetSchema = z.object({ date: z.string(), jobs: z.array(JobSchema) });
export type RunSheet = z.infer<typeof SheetSchema>;

const str = { type: "string" } as const;
const SHEET_JSON_SCHEMA = {
  type: "object", additionalProperties: false, required: ["date", "jobs"],
  properties: {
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

const SHEET_PROMPT = `This is a screenshot of a scaffolding company's run sheet for one truck and one day, in Victoria, Australia.
Read every job row in the order shown, top to bottom, and return:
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
If something can't be read, use an empty string.`;

async function ask(content: Anthropic.Beta.BetaContentBlockParam[], schema: { [key: string]: unknown }, maxTokens = 8000) {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema } },
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude declined to read this image.");
  if (res.stop_reason === "max_tokens") throw new Error("The answer was cut off. Try again.");
  const text = res.content.flatMap(b => (b.type === "text" ? [b.text] : [])).join("");
  return JSON.parse(text);
}

export async function readRunSheet(imageBase64: string, mediaType: "image/png" | "image/jpeg" | "image/webp"): Promise<RunSheet> {
  const out = await ask(
    [
      { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
      { type: "text", text: SHEET_PROMPT.replace("{TODAY}", new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" })) },
    ],
    SHEET_JSON_SCHEMA,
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
