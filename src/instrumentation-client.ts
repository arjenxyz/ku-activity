/**
 * Browser Sentry. `NEXT_PUBLIC_SENTRY_DSN` is inlined at build time: when it is empty the
 * branch below is removed and the SDK is never downloaded or started.
 */
import { baseSentryOptions, DENY_URLS, SENTRY_TUNNEL_PATH } from '@/lib/monitoring/options';

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  void import('@sentry/nextjs').then((Sentry) => {
    Sentry.init({
      ...baseSentryOptions(dsn),
      // Half of browser errors are enough to see a problem; keeps the 5,000/month quota.
      sampleRate: 0.5,
      // Same-origin path, answered by the server SDK; ad blockers do not drop it.
      tunnel: { path: SENTRY_TUNNEL_PATH },
      denyUrls: DENY_URLS,
      // No release-health sessions: one request per page view would waste function invocations.
      integrations: (defaults) => defaults.filter((integration) => integration.name !== 'BrowserSession'),
    });
  });
}
