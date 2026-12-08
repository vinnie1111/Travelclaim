import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Supabase client with the secret key. Server only, and only after checking the signed-in
 * person is a company admin: it skips row level security. Returns null if the key isn't set.
 */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
