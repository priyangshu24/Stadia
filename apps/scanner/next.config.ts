import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://localhost:4000";
const config: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  transpilePackages: ["@stadia/ui"],
  reactStrictMode: true,
  poweredByHeader: false,
  rewrites() { return [{ source: "/api/v1/:path*", destination: `${API_URL}/api/v1/:path*` }]; },
  // Camera + location are this app's job; nothing else is allowed.
  async headers() { return [{ source: "/:path*", headers: [{ key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" }, { key: "Referrer-Policy", value: "no-referrer" }] }]; },
};
export default config;
