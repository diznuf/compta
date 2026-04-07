import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Keep a little headroom above the app's 10MB proof limit for multipart overhead.
      bodySizeLimit: '12mb'
    }
  }
};

export default nextConfig;
