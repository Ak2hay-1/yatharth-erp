import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve("."),
  },
  images: {
    // Vercel's image optimisation quota ran out and uncached sizes failed; serve originals instead.
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "api.yatharthafoods.in", pathname: "/uploads/**" },
      { protocol: "http", hostname: "localhost", pathname: "/uploads/**" },
      { protocol: "http", hostname: "127.0.0.1", pathname: "/uploads/**" },
    ],
  },
};

export default nextConfig;
