import type { NextConfig } from "next";

const config: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  transpilePackages: ["@stadia/ui", "@stadia/stadium-geometry"],
  reactStrictMode: true,
  poweredByHeader: false,
};
export default config;
