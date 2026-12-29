import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  // The floating dev button would cover the bottom-left stream, and Twitch refuses to
  // autoplay a covered video. Errors still show.
  devIndicators: false,
  // Set by the deploy workflow, since GitHub Pages serves from /<repo-name>.
  basePath: process.env.PAGES_BASE_PATH || undefined,
  images: {
    unoptimized: true,
  },
  reactCompiler: true,
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
