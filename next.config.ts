import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
  experimental: {
    // Well documents are up to 4 MB; the default server action limit is 1 MB.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
};

export default nextConfig;
