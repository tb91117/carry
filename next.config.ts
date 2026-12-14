import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The demo video page is the static file public/demo.html; /demo (and /demo/) lead there too.
  async redirects() {
    return [{ source: "/demo", destination: "/demo.html", permanent: false }];
  },
};

export default nextConfig;
