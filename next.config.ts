import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  // The blank form and handwriting font are read from disk when a PDF is made.
  outputFileTracingIncludes: { "/api/claims": ["./assets/**"] },
  // The landing page is plain HTML built with scroll-craft (public/welcome).
  async rewrites() {
    return [
      { source: "/welcome", destination: "/welcome/index.html" },
      { source: "/demo", destination: "/demo/index.html" },
      { source: "/how-to", destination: "/how-to/index.html" },
    ];
  },
  serverExternalPackages: ["pdf-lib", "@pdf-lib/fontkit"],
};

export default nextConfig;
