/**
 * Sentry for the Node.js runtime (route handlers, server components, server actions).
 * Loaded by src/instrumentation.ts only when a DSN is set. See docs/monitoring.md.
 */
import * as Sentry from '@sentry/nextjs';
import { baseSentryOptions, SENTRY_TUNNEL_PATH } from '@/lib/monitoring/options';

const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    ...baseSentryOptions(dsn),
    sampleRate: 1,
    integrations: (defaults) => [
      // No release-health session envelopes: errors only.
      ...defaults.filter((integration) => integration.name !== 'ProcessSession'),
      // Forwards browser events posted to /monitoring, only for this DSN.
      Sentry.serveTunnelIntegration({ path: SENTRY_TUNNEL_PATH }),
      // Handled 500s are logged with console.error (logServerError); report those too.
      Sentry.captureConsoleIntegration({ levels: ['error'] }),
    ],
  });
}
