import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";

// Invite and password links land here. A good link signs the person in and asks them to choose a password.
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const tokenHash = q.get("token_hash");
  const type = q.get("type") as EmailOtpType | null;
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));
  if (!tokenHash || (type !== "invite" && type !== "recovery")) return to("/login?link=bad");

  const supabase = await supabaseServer();
  await supabase.auth.signOut({ scope: "local" }); // someone else signed in on this phone? start fresh
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return to("/login?link=expired");
  return to(`/set-password${type === "invite" ? "?new=1" : ""}`);
}
