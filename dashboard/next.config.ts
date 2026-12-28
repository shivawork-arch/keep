import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // a self-contained server for dashboard/Dockerfile
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: false, // the badge would cover the status bar
};

export default nextConfig;
