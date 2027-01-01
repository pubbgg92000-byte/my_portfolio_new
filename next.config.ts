import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  productionBrowserSourceMaps: true,
  // Silence the multi-lockfile root warning; this folder is the app root.
  outputFileTracingRoot: process.cwd(),
  // The list of projects is part of the home page. A visitor who shortens a project address still finds it.
  async redirects() {
    return [{ source: "/projects", destination: "/#index", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Only the parts that need no nonce: no plugins, no framing, no changed base, forms post here only.
          { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
      {
        // Hashed Next.js assets and converted media are safe to cache for a year.
        source: "/images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/videos/demos/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // Kept for a day, then checked again in the background.
        source: "/:folder(models|textures)/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        // A new version gets a new name. Not for JSON: navmesh-v1.json is rebuilt under the same name.
        source: "/:folder(models|textures|videos)/:path*/:file(.*-v\\d+\\.(?:glb|webp|jpg|png|mp4))",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/models/:path*/:file(.*\\.json)",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
