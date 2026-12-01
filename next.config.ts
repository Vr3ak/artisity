import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    agentUpgrade: "security",
  },
  async rewrites() {
    return [{ source: "/@:username", destination: "/artists/:username" }];
  },
};

export default nextConfig;
