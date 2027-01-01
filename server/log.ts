import * as Sentry from "@sentry/node";

/**
 * The game server's event log, in Sentry's Logs. Quiet until Sentry is started (in tests, and locally without a DSN).
 * Only members are named, by their Clerk id: a guest's token is the secret that holds their seat.
 */
export const log = Sentry.logger;

export const who = (token: string) => (token.startsWith("member:") ? token.slice("member:".length) : "guest");

/** Starts Sentry for the game server, if it was given a DSN. */
export function startSentry() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? "development",
    release: process.env.SENTRY_RELEASE,
    integrations: [Sentry.consoleLoggingIntegration({ levels: ["log", "warn", "error"] })],
  });
}
