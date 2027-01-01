import * as Sentry from "@sentry/nextjs";
import { SENTRY_DSN, SENTRY_ENABLED, SENTRY_ENVIRONMENT } from "@/lib/sentry";

export function register() {
  Sentry.init({
    dsn: SENTRY_DSN.web,
    enabled: SENTRY_ENABLED,
    environment: SENTRY_ENVIRONMENT,
    // Passes on what browsers send through this site.
    integrations: [Sentry.serveTunnelIntegration()],
  });
}

export const onRequestError = Sentry.captureRequestError;
