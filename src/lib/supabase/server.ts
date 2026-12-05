import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Supabase client for server pages, server actions and API routes. Acts as the signed-in user. */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: list => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); }
        catch { /* called from a server page: the proxy refreshes the session instead */ }
      },
    },
  });
}
