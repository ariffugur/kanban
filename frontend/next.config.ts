import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
