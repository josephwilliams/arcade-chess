import * as Sentry from "@sentry/node";

/**
 * The game server's event log is each connection's breadcrumbs, sent with any error. Quiet until Sentry is started
 * (in tests, and locally without a DSN). Only members are named, by their Clerk id: a guest's token is the secret that
 * holds their seat.
 */
export const who = (token: string) => (token.startsWith("member:") ? token.slice("member:".length) : "guest");

type Details = Record<string, string | number | boolean>;

/**
 * One connection's own breadcrumbs, so an error shows what that player did just before it rather than everyone's moves
 * mixed together.
 */
export function trail() {
  const scope = new Sentry.Scope();
  return {
    note(message: string, data: Details = {}, level: "info" | "warning" = "info") {
      scope.addBreadcrumb({ category: "player", message, data, level, timestamp: Date.now() / 1000 });
    },
    user: (token: string) => scope.setUser(token.startsWith("member:") ? { id: who(token) } : null),
    report: (error: unknown) => Sentry.captureException(error, scope),
  };
}

/** Starts Sentry for the game server, if it was given a DSN. */
export function startSentry() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? "development",
    release: process.env.SENTRY_RELEASE,
  });
}
