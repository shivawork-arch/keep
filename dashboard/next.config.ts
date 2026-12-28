import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // a self-contained server for dashboard/Dockerfile
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
