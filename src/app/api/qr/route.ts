import { NextResponse } from 'next/server';
import {
  isApprovalQrCode,
  isCheckinQrToken,
  renderApprovalQrPng,
  renderCheckinQrPng,
} from '@/lib/qr/qr-service';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get('code') ?? '';
  const token = params.get('token') ?? '';

  try {
    if (token) {
      if (!isCheckinQrToken(token)) {
        return NextResponse.json({ error: 'Geçersiz check-in token' }, { status: 400 });
      }
      const png = await renderCheckinQrPng(token);
      return new NextResponse(new Uint8Array(png), {
        headers: {
          'Content-Type': 'image/png',
          'Cache-Control': 'private, max-age=300',
        },
      });
    }

    if (!isApprovalQrCode(code)) {
      return NextResponse.json({ error: 'Geçersiz onay kodu' }, { status: 400 });
    }

    const png = await renderApprovalQrPng(code);
    return new NextResponse(new Uint8Array(png), {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: 'QR üretilemedi' }, { status: 500 });
  }
}

const MAX_BODY_CHARS = 512;

/**
 * Render a QR from a JSON body `{ value }` so tokens never appear in a URL (logs, history).
 * Accepts a check-in / opaque token or an approval code. Always `no-store`.
 */
export async function POST(request: Request) {
  const raw = await request.text().catch(() => '');
  if (raw.length > MAX_BODY_CHARS) {
    return NextResponse.json({ error: 'Geçersiz QR değeri' }, { status: 400 });
  }
  let value = '';
  try {
    const body = JSON.parse(raw) as { value?: unknown } | null;
    value = typeof body?.value === 'string' ? body.value.trim() : '';
  } catch {
    value = '';
  }

  try {
    let png: Buffer;
    if (isCheckinQrToken(value)) {
      png = await renderCheckinQrPng(value);
    } else if (isApprovalQrCode(value)) {
      png = await renderApprovalQrPng(value);
    } else {
      return NextResponse.json({ error: 'Geçersiz QR değeri' }, { status: 400 });
    }
    return new NextResponse(new Uint8Array(png), {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: 'QR üretilemedi' }, { status: 500 });
  }
}
