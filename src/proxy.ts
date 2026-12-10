import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Runs before every page: keeps the login fresh and sends signed-out visitors to /login.
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !/^https?:\/\/[^/]+\/?$/.test(url)) {
    const missing = [!url && "NEXT_PUBLIC_SUPABASE_URL", !key && "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"].filter(Boolean);
    const msg = missing.length
      ? `TravelClaim setup: Vercel is missing ${missing.join(" and ")}. Add it in Vercel > Settings > Environment Variables, then Redeploy.`
      : "TravelClaim setup: NEXT_PUBLIC_SUPABASE_URL should be just the project address, like https://abcd.supabase.co (nothing after .co). Fix it in Vercel > Settings > Environment Variables, then Redeploy.";
    return new NextResponse(msg, { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  // Plain public pages (landing, demo, how-to, privacy, terms) need no login check: skip the trip to Supabase.
  const p0 = request.nextUrl.pathname;
  if (p0.startsWith("/welcome") || p0.startsWith("/demo") || p0.startsWith("/how-to") || p0.startsWith("/watch") || p0 === "/try" || p0 === "/privacy" || p0 === "/terms") return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const signedIn = !!data?.claims;
  const path = request.nextUrl.pathname;
  const isPublic = path === "/login" || path === "/problem" || path === "/set-password" || path.startsWith("/auth/") || path.startsWith("/join/") || path.startsWith("/welcome") || path.startsWith("/demo") || path.startsWith("/how-to") || path.startsWith("/watch") || path.startsWith("/api/");
  if (!signedIn && !isPublic) {
    // Signed-out visitors to the front page see the welcome page; anywhere else goes to sign in.
    return NextResponse.redirect(new URL(path === "/" ? "/welcome" : "/login", request.url));
  }
  if (signedIn && path === "/login") return NextResponse.redirect(new URL("/", request.url));
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|webmanifest|mp4)$).*)"],
};
