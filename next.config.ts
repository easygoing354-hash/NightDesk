import type { NextConfig } from "next";
import { FUNCTIONS } from "./src/lib/commands";

const functions = Object.values(FUNCTIONS);
// Screens about a stock are at /TICKER/FUNCTION, the others at /FUNCTION.
const withTicker = functions.filter((f) => f.needsTicker || f.code === "COMP").map((f) => f.code);
const alone = functions.filter((f) => !f.needsTicker).map((f) => f.code);

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Every screen address serves the one app page (see src/lib/urls.ts).
  async rewrites() {
    return [
      { source: `/:ticker/:fn(${withTicker.join("|")})`, destination: "/" },
      { source: `/:fn(${alone.join("|")})`, destination: "/" },
    ];
  },
};

export default nextConfig;
