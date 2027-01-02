import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const wantsMarkdown = [{ type: "header" as const, key: "accept", value: "(.*)text/markdown(.*)" }];

/** Enforced now: rules that can't break anything the site does. */
const CSP = ["frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'"].join("; ");

/**
 * The whole policy, reported to Sentry but not enforced until the reports show nothing real is blocked. Inline scripts
 * stay allowed: the static shell can't carry a per-request nonce.
 */
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://clerk.arcadechess.org https://*.protect.clerk.com:* https://*.clerk.accounts.dev https://challenges.cloudflare.com https://www.googletagmanager.com",
  "connect-src 'self' wss://*.vercel.run https://clerk.arcadechess.org https://*.protect.clerk.com:* https://*.clerk.accounts.dev https://clerk-telemetry.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
  "img-src 'self' data: blob: https://img.clerk.com https://www.googletagmanager.com https://*.google-analytics.com",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "media-src 'self'",
  "worker-src 'self' blob:",
  "frame-src https://challenges.cloudflare.com https://clerk.arcadechess.org https://*.clerk.accounts.dev",
  "form-action 'self'",
  CSP,
  "report-uri https://o4510605620543488.ingest.us.sentry.io/api/4512703786778624/security/?sentry_key=5905ddeb6668e2819dc771d5e86ed237",
].join("; ");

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
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
        { key: "Content-Security-Policy", value: CSP },
        { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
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

// Uploads source maps so Sentry's stack traces show the real code, then deletes them so the public never gets them.
// Skipped without a token, as in local builds.
export default withSentryConfig(nextConfig, {
  org: "dilo-kh",
  project: "arcade-chess-web",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
});
