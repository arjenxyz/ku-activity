/**
 * Shared Sentry settings for the browser, Node and Edge runtimes.
 *
 * Free-tier rules (Sentry Developer plan, 5,000 errors a month):
 * errors only (no tracing, replay or profiling), expected errors ignored,
 * every event scrubbed by `scrubEvent` before it leaves the app.
 * Everything is off when the DSN is empty (local, CI, forks).
 */
import { scrubEvent } from './scrub';

/** Fixed same-origin path the browser posts events to, so ad blockers do not drop them. */
export const SENTRY_TUNNEL_PATH = '/monitoring';

/** Error codes that are part of normal operation (auth, permissions, validation, user input). */
export const EXPECTED_ERROR_CODES = [
  'UNAUTHORIZED',
  'Unauthorized',
  'FORBIDDEN',
  'NOT_FOUND',
  'INVALID_INPUT',
  'VALIDATION_ERROR',
  'RATE_LIMITED',
] as const;

/** Messages Sentry should never count against the quota (matched as substrings or regexes). */
export const IGNORE_ERRORS: Array<string | RegExp> = [
  ...EXPECTED_ERROR_CODES.map((code) => new RegExp(`^(Error: )?${code}$`)),
  'AbortError',
  'The user aborted a request',
  'The operation was aborted',
  'signal is aborted without reason',
  // Next.js control flow, not errors.
  'NEXT_REDIRECT',
  'NEXT_NOT_FOUND',
  'NEXT_HTTP_ERROR_FALLBACK',
  'DYNAMIC_SERVER_USAGE',
  // Browser noise outside our control.
  'ResizeObserver loop limit exceeded',
  'ResizeObserver loop completed with undelivered notifications',
  'Non-Error promise rejection captured',
  /^Load failed$/,
  /^Failed to fetch$/,
  /^NetworkError when attempting to fetch resource\.?$/,
  /ChunkLoadError/,
  /Loading chunk [\w-]+ failed/,
];

/** Browser errors from extensions and injected scripts. */
export const DENY_URLS: RegExp[] = [/^chrome(-extension)?:\/\//i, /^moz-extension:\/\//i, /^safari(-web)?-extension:\/\//i];

type MaybeCodedError = { name?: unknown; code?: unknown; message?: unknown; status?: unknown };

/** True for errors that are expected in normal use and must not be reported. */
export function isExpectedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return typeof error === 'string' && (EXPECTED_ERROR_CODES as readonly string[]).includes(error);
  }
  const e = error as MaybeCodedError;
  if (e.name === 'AbortError' || e.name === 'ZodError' || e.name === 'ValidationError') return true;
  if (typeof e.code === 'string' && (EXPECTED_ERROR_CODES as readonly string[]).includes(e.code)) return true;
  if (typeof e.message === 'string' && (EXPECTED_ERROR_CODES as readonly string[]).includes(e.message)) return true;
  if (typeof e.status === 'number' && e.status >= 400 && e.status < 500) return true;
  return false;
}

/** `beforeSend` for every runtime: drop expected errors, scrub the rest. */
export function beforeSend<T>(event: T, hint?: { originalException?: unknown }): T | null {
  if (hint && isExpectedError(hint.originalException)) return null;
  return scrubEvent(event);
}

/** `beforeBreadcrumb`: console breadcrumbs repeat error text; keep only the level, scrubbing happens in `beforeSend`. */
export function beforeBreadcrumb<T extends { category?: string; message?: string; data?: unknown }>(crumb: T): T | null {
  if (crumb.category === 'console') return { ...crumb, message: undefined, data: undefined };
  return crumb;
}

/** Turns off every optional data collector of the SDK (cookies, headers, bodies, query, user, variables). */
export const DATA_COLLECTION: {
  userInfo: boolean;
  cookies: boolean;
  httpHeaders: { request: { allow: string[] }; response: boolean };
  httpBodies: never[];
  urlQueryParams: boolean;
  graphQL: { document: boolean; variables: boolean };
  genAI: { inputs: boolean; outputs: boolean };
  mcp: { inputs: boolean; outputs: boolean };
  databaseQueryData: boolean;
  queues: boolean;
  stackFrameVariables: boolean;
} = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: ['user-agent', 'content-type', 'accept-language'] }, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
};

/** Environment label shown in Sentry (production / preview / development). */
export function sentryEnvironment(): string {
  return process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL_ENV || process.env.NODE_ENV || 'development';
}

/** Options shared by every runtime; the runtime files add their own integrations. */
export function baseSentryOptions(dsn: string) {
  return {
    dsn,
    environment: sentryEnvironment(),
    // Errors only. Leaving tracesSampleRate undefined turns tracing off completely
    // (0 would still load tracing code and add trace headers).
    tracesSampleRate: undefined,
    dataCollection: DATA_COLLECTION,
    ignoreErrors: IGNORE_ERRORS,
    maxBreadcrumbs: 30,
    sendClientReports: false,
    beforeSend,
    beforeBreadcrumb,
  };
}
