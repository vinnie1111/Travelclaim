/** The address subbies get in invite and join links. */
export const DEFAULT_SITE_URL = "https://travelclaimapp.com";

type Env = { SITE_URL?: string; VERCEL_ENV?: string };

/**
 * Which address to put in links we hand out.
 * 1. SITE_URL in Vercel, if set (lets the domain change without a code change).
 * 2. The live site always uses travelclaimapp.com, even if the admin opened the old
 *    travelclaim.vercel.app address.
 * 3. Anywhere else (local testing, Vercel previews) use the address the page was opened on,
 *    so test links point at the test copy.
 */
export function pickSiteUrl(requestOrigin: string, env: Env = process.env as Env): string {
  const set = env.SITE_URL?.trim();
  if (set) return set.replace(/\/+$/, "");
  if (env.VERCEL_ENV === "production") return DEFAULT_SITE_URL;
  return requestOrigin;
}
