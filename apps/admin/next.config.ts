import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@stadia/ui", "@stadia/stadium-geometry"],
  reactStrictMode: true,
  poweredByHeader: false,
};
export default config;
