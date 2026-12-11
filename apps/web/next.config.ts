import type { NextConfig } from "next";

// On Vercel the hosted API is the default, so no project settings are needed; API_URL overrides it.
const API_URL = process.env.API_URL || (process.env.VERCEL ? "https://stadia-sg17.onrender.com" : "http://localhost:4000");

const config: NextConfig = {
  // The browser (live seat updates) and server rendering use the same API address as the rewrite below.
  env: { API_URL, NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || API_URL },
  transpilePackages: ["@stadia/ui", "@stadia/stadium-geometry", "@stadia/stadium-engine", "@stadia/shared"],
  reactStrictMode: true,
  // Lets a second dev server (e.g. the E2E harness on :3010) run from the same folder.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  poweredByHeader: false,
  // Same-origin API: the browser talks to /api/v1 on this host, so the session cookie stays first-party.
  rewrites() { return [{ source: "/api/v1/:path*", destination: `${API_URL}/api/v1/:path*` }]; },
};
export default config;
