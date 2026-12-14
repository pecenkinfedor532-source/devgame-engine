import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The sandbox gateway proxies requests with its own origin (127.0.0.1,
  // preview hosts). Without these, Next dev blocks /_next/hmr and client
  // bootstrap as cross-origin and the page never hydrates.
  allowedDevOrigins: ["localhost", "127.0.0.1", "*.space-z.ai", "*.z.ai"],
  turbopack: {
    rules: {
      "*.css": {
        "loaders": ["@tailwindcss/turbopack"],
        "as": "*.css",
      },
    },
  },
};

export default nextConfig;
