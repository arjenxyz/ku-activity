import { afterEach, describe, expect, it, vi } from 'vitest';
import { formRequest, jsonRequest, mockSession, routeParams, sessionFor } from '../helpers';
import { PAY01_MERGED } from '../helpers/features';
import { ROUTE_MATRIX, ROUTE_MODULES, type MatrixRow } from './route-matrix';

// Keep OCR out of the matrix: an upload reaching extraction gets empty text.
vi.mock('@/lib/payments/ocr', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/payments/ocr')>()),
  extractReceiptContent: vi.fn(async () => ({ text: '', method: 'empty', pageCount: 1 })),
}));

const MERGED = { 'PAY-01': PAY01_MERGED } as const;

function buildUrl(row: MatrixRow) {
  let path = row.route;
  for (const [key, value] of Object.entries(row.params ?? {})) {
    path = path.replace(`[${key}]`, encodeURIComponent(value));
  }
  return row.query ? `${path}?${row.query}` : path;
}

function buildRequest(row: MatrixRow) {
  const url = buildUrl(row);
  if (row.form) {
    const fields = Object.fromEntries(Object.entries(row.body ?? {}).map(([k, v]) => [k, String(v)]));
    return formRequest(url, fields, undefined, row.method);
  }
  const req = jsonRequest(url, row.method, row.body);
  for (const [k, v] of Object.entries(row.headers ?? {})) req.headers.set(k, v);
  return req;
}

function label(row: MatrixRow) {
  const target = row.params || row.query ? ` ${buildUrl(row).replace(row.route, '').trim() || ''}` : '';
  return `${row.method} ${row.route}${target} as ${row.role} → ${row.expected}`;
}

afterEach(() => vi.unstubAllEnvs());

describe('route authorization matrix', () => {
  it('every route module in src/app/api is listed', async () => {
    const { globSync } = await import('node:fs');
    const files = globSync('src/app/api/**/route.ts').map((f) =>
      '/' + f.replace(/\\/g, '/').replace(/^src\/app\//, '').replace(/\/route\.ts$/, '')
    );
    // Routes with no auth decisions to make (static assets, health).
    const exempt = new Set(['/api/pwa-icon/[size]', '/api/qr', '/api/public/supabase-status', '/api/demo/logout']);
    const missing = files.filter((r) => !exempt.has(r) && !(r in ROUTE_MODULES));
    expect(missing).toEqual([]);
  });

  for (const row of ROUTE_MATRIX) {
    const skip = row.requires ? !MERGED[row.requires] : false;
    it.skipIf(skip)(label(row), async () => {
      for (const [key, value] of Object.entries(row.env ?? {})) vi.stubEnv(key, value);
      mockSession(sessionFor(row.role));
      const load = ROUTE_MODULES[row.route];
      expect(load, `no module for ${row.route}`).toBeTypeOf('function');
      const mod = await load();
      const handler = mod[row.method] as ((req: Request, ctx?: unknown) => Promise<Response>) | undefined;
      expect(handler, `${row.route} exports no ${row.method}`).toBeTypeOf('function');
      const res = await handler!(buildRequest(row), routeParams(row.params ?? {}));
      expect(res.status, row.note).toBe(row.expected);
    });
  }
});
