import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { getDb } from '@/lib/data/db';
import { isLegacyDemo } from '@/lib/data/errors';
import { getRegistrationToken, registrationErrorResponse } from '@/lib/data/registrations';

type Params = { params: Promise<{ id: string }> };

const NO_STORE = { 'Cache-Control': 'no-store' };

/** Returns the opaque check-in token for the student's own registration QR. */
export async function GET(request: Request, { params }: Params) {
  const auth = await requireRole(['student', 'admin']);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (isLegacyDemo(auth.user)) {
    return NextResponse.json({ error: 'Kayıt bulunamadı' }, { status: 404, headers: NO_STORE });
  }
  const eventId = new URL(request.url).searchParams.get('eventId')?.trim() || null;
  try {
    const db = await getDb();
    const result = await getRegistrationToken(db, id, auth.user, eventId);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status, headers: NO_STORE });
    }
    return NextResponse.json(result.body, { headers: NO_STORE });
  } catch (error) {
    const response = registrationErrorResponse(error, 'Token okunamadı');
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }
}
