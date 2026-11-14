import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "www.nps.gov", pathname: "/**" },
    ],
  },
};

export default nextConfig;
