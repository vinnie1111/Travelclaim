import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanupSandboxes } from "@/lib/demo/sandbox";

export const maxDuration = 60;

// Nightly (vercel.json cron): deletes "Try the demo" companies older than 24 hours. Only ever touches demo companies,
// so it's safe for anyone to call; with CRON_SECRET set in Vercel, only Vercel's cron can.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not allowed", { status: 401 });
  const admin = supabaseAdmin();
  if (!admin) return Response.json({ removed: 0 });
  let removed = 0;
  for (let i = 0; i < 5; i++) { const n = await cleanupSandboxes(admin); removed += n; if (n < 20) break; }
  return Response.json({ removed });
}
