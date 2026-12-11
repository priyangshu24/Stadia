import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

const config: NextConfig = {
  transpilePackages: ["@stadia/ui", "@stadia/stadium-geometry", "@stadia/stadium-engine", "@stadia/shared"],
  reactStrictMode: true,
  // Lets a second dev server (e.g. the E2E harness on :3010) run from the same folder.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  poweredByHeader: false,
  // Same-origin API: the browser talks to /api/v1 on this host, so the session cookie stays first-party.
  rewrites() { return [{ source: "/api/v1/:path*", destination: `${API_URL}/api/v1/:path*` }]; },
};
export default config;
