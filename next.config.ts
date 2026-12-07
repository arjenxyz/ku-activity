import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs/config';

/** Origin of the Supabase project (https + wss for Realtime), or nothing when unset. */
function supabaseOrigins(): string[] {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return [];
  try {
    const url = new URL(raw);
    const wss = `${url.protocol === 'http:' ? 'ws:' : 'wss:'}//${url.host}`;
    return [url.origin, wss];
  } catch {
    return [];
  }
}

/** ArjenHub-Sign ("ArjenHub ile giriş") origin, or nothing when the feature is off. */
function arjenHubOrigin(): string[] {
  const raw = process.env.NEXT_PUBLIC_ARJENHUB_SSO_URL;
  if (!raw) return [];
  try {
    return [new URL(raw).origin];
  } catch {
    return [];
  }
}

/**
 * Report-only for now: browsers log violations but block nothing.
 * Enforcing it later needs nonces for Next's inline bootstrap scripts.
 */
function contentSecurityPolicy(): string {
  const supabase = supabaseOrigins();
  // /auth/arjenhub loads the hosted gate script and the gate calls the SSO API from our page.
  const arjenhub = arjenHubOrigin();
  // BOT-01: Cloudflare Turnstile loads a script and an iframe from this origin.
  const turnstile = 'https://challenges.cloudflare.com';
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", turnstile, ...arjenhub],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', ...supabase.slice(0, 1), ...arjenhub],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", ...supabase, turnstile, ...arjenhub],
    'frame-src': ["'self'", turnstile],
    'media-src': ["'self'", 'blob:'],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // camera=(self): the staff QR scanner needs the camera on our own origin.
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
  { key: 'Content-Security-Policy-Report-Only', value: contentSecurityPolicy() },
];

const nextConfig: NextConfig = {
  serverExternalPackages: ['tesseract.js', 'tesseract.js-core', 'sharp', 'mupdf'],
  outputFileTracingIncludes: {
    '/api/payments/claims': [
      './src/lib/payments/tessdata/**/*',
      './node_modules/tesseract.js/**/*',
      './node_modules/tesseract.js-core/**/*',
      './node_modules/mupdf/dist/**/*',
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
  async redirects() {
    // Yasal metinlerin kısa/alternatif adresleri
    return [
      { source: '/kosullar', destination: '/kullanim-sartlari', permanent: true },
      { source: '/cerezler', destination: '/cerez', permanent: true },
      { source: '/aydinlatma', destination: '/kvkk', permanent: true },
    ];
  },
};

/**
 * Sentry (MON-01, docs/monitoring.md) wraps the build only when a DSN is set, so local, CI and
 * fork builds stay free of it. Source maps are uploaded only with SENTRY_AUTH_TOKEN and are
 * always deleted from the public output afterwards. The browser tunnel (/monitoring) is
 * same-origin, so connect-src 'self' already allows it.
 */
// Defined (possibly empty) so Next inlines it and drops the browser SDK from the bundle when unset.
process.env.NEXT_PUBLIC_SENTRY_DSN ??= '';
const sentryEnabled = Boolean(process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN);

export default sentryEnabled
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: !process.env.CI,
      telemetry: false,
      sourcemaps: {
        disable: !process.env.SENTRY_AUTH_TOKEN,
        deleteSourcemapsAfterUpload: true,
      },
      bundleSizeOptimizations: {
        excludeDebugStatements: true,
        excludeTracing: true,
        excludeReplayShadowDom: true,
        excludeReplayIframe: true,
      },
      routeManifestInjection: false,
      suppressOnRouterTransitionStartWarning: true,
    })
  : nextConfig;
