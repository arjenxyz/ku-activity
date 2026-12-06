import { describe, expect, it } from 'vitest';
import { GET, POST } from '@/app/api/qr/route';

function post(body: unknown) {
  return POST(
    new Request('http://localhost:3000/api/qr', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  );
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

describe('POST /api/qr', () => {
  it('renders a check-in token from the body, not the URL', async () => {
    const response = await post({ value: 'A'.repeat(43) });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('cache-control')).toBe('no-store');
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 4)]).toEqual(PNG_MAGIC);
  });

  it('renders an approval code', async () => {
    const response = await post({ value: 'ku-ab12' });
    expect(response.status).toBe(200);
  });

  it.each([{}, { value: '' }, { value: 'short' }, { value: 'has spaces in it but long enough' }, 'not json', { value: 'A'.repeat(600) }])(
    'rejects %o',
    async (body) => {
      const response = await post(body);
      expect(response.status).toBe(400);
    }
  );
});

describe('GET /api/qr (kept for other screens)', () => {
  it('still renders ?token=', async () => {
    const response = await GET(new Request(`http://localhost:3000/api/qr?token=${'A'.repeat(43)}`));
    expect(response.status).toBe(200);
  });
});
