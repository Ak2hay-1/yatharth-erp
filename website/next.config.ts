import type { NextConfig } from "next";
import path from "path";

// Preview deployments have no env of their own, so they would show an empty catalogue.
// They read the public catalogue instead; production and local builds are unchanged.
const previewApiUrl =
  process.env.VERCEL_ENV === "preview" && !process.env.NEXT_PUBLIC_API_URL
    ? { NEXT_PUBLIC_API_URL: "https://api.yatharthafoods.in", NEXT_PUBLIC_PREVIEW: "1" }
    : {};

const nextConfig: NextConfig = {
  env: previewApiUrl,
  turbopack: {
    root: path.resolve("."),
  },
  // The nav calls the price list "E-Catalog", so people type this path.
  async redirects() {
    return [{ source: "/e-catalog", destination: "/price-list", permanent: true }];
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
