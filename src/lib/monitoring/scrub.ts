/**
 * Removes personal data and secrets from a Sentry event before it leaves the app (`beforeSend`).
 *
 * Pure and framework-free so it runs the same in the browser, Node and Edge, and can be unit-tested.
 * Anything that looks like personal data becomes `[redacted]`; whole sections that may hold it
 * (cookies, request bodies, query strings, user, stack variables) are dropped.
 */

export const REDACTED = '[redacted]';

/** Field names whose values are always personal or secret, whatever the value looks like. */
const SENSITIVE_KEY =
  /(pass(word)?|secret|token|api[-_]?key|auth|cookie|session|jwt|e-?mail|phone|gsm|tel(efon)?|iban|student[-_]?(no|num|number|id)|ogrenci|öğrenci|school[-_]?number|tc[-_]?(kimlik|no)|national[-_]?id|full[-_]?name|first[-_]?name|last[-_]?name|ad[-_]?soyad|^name$|^ad$|^soyad$|address|adres|birth|dogum|doğum|receipt|dekont|account[-_]?(no|number)|card|kart|cvv|cvc|signature|qr[-_]?(code|token|payload)|ip[-_]?address|^ip$)/i;

/** Headers that are never sent, even partly. */
const DROPPED_HEADERS = new Set([
  'cookie',
  'set-cookie',
  'authorization',
  'proxy-authorization',
  'x-vercel-cron-secret',
  'x-forwarded-for',
  'x-real-ip',
  'x-vercel-forwarded-for',
  'x-vercel-proxied-for',
  'cf-connecting-ip',
  'true-client-ip',
  'forwarded',
]);

const STRING_PATTERNS: RegExp[] = [
  // JWT (header.payload.signature), incl. Supabase access tokens.
  /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g,
  // Bearer tokens written into messages.
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
  // E-mail addresses.
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  // IBAN (TR and others), with or without spaces.
  /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g,
  // UUIDs (registration ids, QR / cash tokens, user ids).
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
  // International phone numbers: +90 5xx..., 0090...
  /(?:\+|\b00)\d{1,3}[\s().-]*\d(?:[\s().-]*\d){6,13}\b/g,
  // Turkish mobile numbers without country code: 05xx xxx xx xx, 5xx xxx xxxx.
  /\b0?5\d{2}[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g,
  // Long opaque tokens (hex / base64url, 32+ chars): signed links, API keys, HMACs.
  /\b[A-Za-z0-9_-]{32,}\b/g,
];

/** Replaces e-mails, phones, IBANs, UUIDs, JWTs and long tokens in free text. */
export function scrubString(value: string): string {
  let out = value;
  for (const pattern of STRING_PATTERNS) out = out.replace(pattern, REDACTED);
  return out;
}

/** Drops query string and fragment, then scrubs the path (ids in paths become `[redacted]`). */
export function scrubUrl(value: string): string {
  const cut = value.search(/[?#]/);
  return scrubString(cut === -1 ? value : value.slice(0, cut));
}

const MAX_DEPTH = 8;

/** Deep-scrubs any JSON-like value: sensitive keys are redacted, strings are pattern-scrubbed. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return scrubString(value);
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return REDACTED;
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY.test(key)) {
      out[key] = item === null || item === undefined ? item : REDACTED;
    } else if (/url$|^from$|^to$/i.test(key) && typeof item === 'string') {
      out[key] = scrubUrl(item);
    } else {
      out[key] = scrubValue(item, depth + 1);
    }
  }
  return out;
}

/** Contexts the SDK fills itself (OS, browser, runtime…): their `name` fields are not personal. */
const SDK_CONTEXTS = new Set(['os', 'browser', 'runtime', 'device', 'app', 'culture', 'trace', 'cloud_resource', 'nextjs', 'react']);

function scrubStringsDeep(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return scrubString(value);
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return REDACTED;
  if (Array.isArray(value)) return value.map((item) => scrubStringsDeep(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, scrubStringsDeep(v, depth + 1)])
  );
}

function scrubContexts(contexts: unknown): unknown {
  if (contexts === null || typeof contexts !== 'object' || Array.isArray(contexts)) return scrubValue(contexts);
  const out: Record<string, unknown> = {};
  for (const [name, ctx] of Object.entries(contexts as Record<string, unknown>)) {
    out[name] = SDK_CONTEXTS.has(name) ? scrubStringsDeep(ctx) : scrubValue(ctx);
  }
  return out;
}

function scrubHeaders(headers: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (DROPPED_HEADERS.has(lower)) continue;
    if (SENSITIVE_KEY.test(lower)) continue;
    if (typeof value !== 'string') continue;
    out[name] = lower === 'referer' || lower === 'referrer' ? scrubUrl(value) : scrubString(value);
  }
  return out;
}

/** Minimal shape of the parts of a Sentry event the scrubber touches. */
type Frame = { vars?: unknown; [key: string]: unknown };
type ScrubbableEvent = {
  message?: string;
  logentry?: { message?: string; params?: unknown[] };
  user?: unknown;
  request?: {
    url?: string;
    headers?: Record<string, unknown>;
    cookies?: unknown;
    data?: unknown;
    query_string?: unknown;
    env?: unknown;
    [key: string]: unknown;
  };
  exception?: {
    values?: Array<{ value?: string; stacktrace?: { frames?: Frame[] }; [key: string]: unknown }>;
  };
  breadcrumbs?: Array<{ message?: string; data?: unknown; [key: string]: unknown }>;
  extra?: unknown;
  contexts?: unknown;
  tags?: unknown;
  transaction?: string;
  server_name?: string;
  [key: string]: unknown;
};

/**
 * Scrubs a Sentry event in place and returns it. Works on any event type (error, message).
 * Never throws: on an unexpected shape it returns a stripped event rather than a leaky one.
 */
export function scrubEvent<T>(event: T): T {
  const e = event as unknown as ScrubbableEvent;
  try {
    // Who the user is never goes to Sentry (not even the IP that the SDK may infer).
    delete e.user;
    delete e.server_name;

    if (e.request) {
      delete e.request.cookies;
      delete e.request.data;
      delete e.request.query_string;
      delete e.request.env;
      if (typeof e.request.url === 'string') e.request.url = scrubUrl(e.request.url);
      if (e.request.headers) e.request.headers = scrubHeaders(e.request.headers);
    }

    if (typeof e.message === 'string') e.message = scrubString(e.message);
    if (e.logentry) {
      if (typeof e.logentry.message === 'string') e.logentry.message = scrubString(e.logentry.message);
      if (e.logentry.params) e.logentry.params = scrubValue(e.logentry.params) as unknown[];
    }
    if (typeof e.transaction === 'string') e.transaction = scrubUrl(e.transaction);

    for (const ex of e.exception?.values ?? []) {
      if (typeof ex.value === 'string') ex.value = scrubString(ex.value);
      for (const frame of ex.stacktrace?.frames ?? []) delete frame.vars;
    }

    if (Array.isArray(e.breadcrumbs)) {
      e.breadcrumbs = e.breadcrumbs.map((crumb) => ({
        ...crumb,
        message: typeof crumb.message === 'string' ? scrubString(crumb.message) : crumb.message,
        data: crumb.data === undefined ? undefined : scrubValue(crumb.data),
      }));
    }

    if (e.extra !== undefined) e.extra = scrubValue(e.extra);
    if (e.contexts !== undefined) e.contexts = scrubContexts(e.contexts);
    if (e.tags !== undefined) e.tags = scrubValue(e.tags);
    return event;
  } catch {
    return {
      event_id: (e as { event_id?: unknown }).event_id,
      level: (e as { level?: unknown }).level,
      message: 'Event dropped by scrubber (unexpected shape)',
    } as unknown as T;
  }
}
