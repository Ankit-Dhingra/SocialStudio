// Error reporting to Sentry for the website and studio, only when VITE_SENTRY_DSN is set (Vercel → Environment Variables).
// The SDK is loaded on demand, so visitors download nothing extra when it is off. No personal data: errors only, no replays.
const dsn = import.meta.env.VITE_SENTRY_DSN;
let sentry = null;
const early = [];

if (dsn) {
  import('@sentry/react').then(Sentry => {
    Sentry.init({
      dsn,
      environment: import.meta.env.MODE,
      tracesSampleRate: 0,
      beforeSend(event) {
        if (event.request) { delete event.request.cookies; delete event.request.headers; }
        if (event.user) event.user = { id: event.user.id };
        return event;
      },
    });
    sentry = Sentry;
    early.splice(0).forEach(([error, extra]) => Sentry.captureException(error, { extra }));
  }).catch(() => { /* reporting is best effort */ });
}

/** Reports an error that the app caught (an error screen, a failed load). */
export function reportError(error, extra) {
  if (!dsn) return;
  if (sentry) sentry.captureException(error, { extra });
  else if (early.length < 20) early.push([error, extra]);
}

/** The signed-in account (id only) for the next reports. */
export function setReportUser(id) {
  if (sentry && id) sentry.setUser({ id });
}
