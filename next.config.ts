import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The proxy buffers request bodies only up to 10 MB by default; uploads go up to 20 MB.
  experimental: { proxyClientMaxBodySize: "21mb" },
};

export default nextConfig;
