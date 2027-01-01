/**
 * Where errors and the event log go: Sentry projects arcade-chess-web and arcade-chess-server. DSNs only let you send
 * events, so they can be public. Nothing is sent from local development.
 */
export const SENTRY_DSN = {
  web: "https://5905ddeb6668e2819dc771d5e86ed237@o4510605620543488.ingest.us.sentry.io/4512703786778624",
  server: "https://7acd49a811078b170b59e207e63ece93@o4510605620543488.ingest.us.sentry.io/4512703795298304",
};

/** production or preview on Vercel, so the two can be told apart in Sentry. */
export const SENTRY_ENVIRONMENT = process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV ?? "development";
export const SENTRY_ENABLED = process.env.NODE_ENV === "production" && SENTRY_ENVIRONMENT !== "development";
