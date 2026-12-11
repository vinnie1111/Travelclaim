import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  // The blank form and handwriting font are read from disk when a PDF is made.
  outputFileTracingIncludes: { "/api/claims": ["./assets/**"], "/try": ["./assets/**"] },
  // The landing page is plain HTML built with scroll-craft (public/welcome).
  async rewrites() {
    return [
      { source: "/welcome", destination: "/welcome/index.html" },
      { source: "/demo", destination: "/demo/index.html" },
      { source: "/how-to", destination: "/how-to/index.html" },
      { source: "/watch", destination: "/watch/index.html" }, // TEMP pitch video page (public/watch)
      { source: "/watch/overview", destination: "/watch/overview/index.html" }, // second pitch video (subbie version)
    ];
  },
  // TEMP pitch video page: keep it out of search results.
  async headers() {
    return [{ source: "/watch/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
            { source: "/watch", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
  serverExternalPackages: ["pdf-lib", "@pdf-lib/fontkit"],
};

export default nextConfig;
