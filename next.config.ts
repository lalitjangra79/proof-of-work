import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ["pg"],
  experimental: { serverActions: { bodySizeLimit: "350kb" } },
};

export default config;
