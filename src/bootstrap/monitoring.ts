// Error reporting to Sentry for the API and the render worker, only when SENTRY_DSN is set (Render → Environment).
// Personal data is not sent: no request bodies, cookies or IP addresses; users are known by their account id only.
import * as Sentry from '@sentry/node';

const dsn = process.env.SENTRY_DSN?.trim();
export const monitoring = !!dsn;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV || 'development',
    release: process.env.RENDER_GIT_COMMIT?.slice(0, 7),
    tracesSampleRate: 0,
    beforeSend(event) {
      if (event.request) { delete event.request.data; delete event.request.cookies; delete event.request.headers; }
      if (event.user) event.user = { id: event.user.id };
      return event;
    },
  });
}

/** Reports an error that was handled (logged) but should still reach the owner. */
export function reportError(error: unknown, context?: Record<string, unknown>) {
  if (!dsn) return;
  Sentry.captureException(error, context ? { extra: context } : undefined);
}
