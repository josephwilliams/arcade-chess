import * as Sentry from "@sentry/nextjs";
import { SENTRY_DSN, SENTRY_ENABLED, SENTRY_ENVIRONMENT } from "@/lib/sentry";

// Errors, plus breadcrumbs of clicks, pages, requests and the game server's messages (see lib/socket.ts). Sent
// through this site, so ad blockers don't drop them.
Sentry.init({
  dsn: SENTRY_DSN.web,
  enabled: SENTRY_ENABLED,
  environment: SENTRY_ENVIRONMENT,
  tunnel: true,
  maxBreadcrumbs: 200,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
