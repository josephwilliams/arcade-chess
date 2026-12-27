import type { NextConfig } from "next";

const wantsMarkdown = [{ type: "header" as const, key: "accept", value: "(.*)text/markdown(.*)" }];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Agents that ask for Markdown get it; browsers never do.
  rewrites: async () => ({
    beforeFiles: [{ source: "/", has: wantsMarkdown, destination: "/index.md" }],
    afterFiles: [],
    fallback: [{ source: "/:path*", has: wantsMarkdown, destination: "/not-found.md" }],
  }),
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
