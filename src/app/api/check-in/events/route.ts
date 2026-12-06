import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { listCheckinEvents } from '@/lib/data/checkin';
import { getDb } from '@/lib/data/db';
import { dataErrorResponse } from '@/lib/data/errors';

export const dynamic = 'force-dynamic';

/** Events the caller may scan (same JSON shape as `GET /api/events`). */
export async function GET() {
  const auth = await requireRole(['staff', 'admin']);
  if (!auth.ok) return auth.response;
  try {
    const db = await getDb();
    const events = await listCheckinEvents(db, auth.user);
    return NextResponse.json({ events }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return dataErrorResponse(error, 'Etkinlikler yüklenemedi');
  }
}
