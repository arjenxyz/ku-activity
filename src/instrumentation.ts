import type { Instrumentation } from 'next';

/** Sentry is optional: with no DSN nothing is imported and nothing is sent (local, CI, forks). */
function sentryEnabled(): boolean {
  return Boolean(process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN);
}

export async function register() {
  if (!sentryEnabled()) return;
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('../sentry.server.config');
  if (process.env.NEXT_RUNTIME === 'edge') await import('../sentry.edge.config');
}

/** Errors thrown in server components, route handlers and server actions. */
export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!sentryEnabled()) return;
  const { captureRequestError } = await import('@sentry/nextjs');
  captureRequestError(...args);
};
