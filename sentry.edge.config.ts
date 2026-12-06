/**
 * Sentry for the Edge runtime (middleware). Loaded by src/instrumentation.ts only when a DSN is set.
 */
import * as Sentry from '@sentry/nextjs';
import { baseSentryOptions } from '@/lib/monitoring/options';

const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({ ...baseSentryOptions(dsn), sampleRate: 1 });
}
