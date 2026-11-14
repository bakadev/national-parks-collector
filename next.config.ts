import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // With an NPS key, a build calls NPS per park. A page awaits details and alerts in parallel, so its worst
  // case is NPS_TIMEOUT_MS (90s, src/lib/nps/client.ts) plus render time. Keep this above that, so a slow NPS cannot fail the build.
  staticPageGenerationTimeout: 240,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "www.nps.gov", pathname: "/**" },
    ],
  },
};

export default nextConfig;
