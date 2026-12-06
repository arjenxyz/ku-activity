import { NextResponse } from 'next/server';
import { getDb } from '@/lib/data/db';
import { dataErrorResponse } from '@/lib/data/errors';
import { listVisibleEvents } from '@/lib/data/events-read';

export const dynamic = 'force-dynamic';

/** Public event list. RLS hides draft and archived events from everyone but admins and assigned staff. */
export async function GET() {
  try {
    const db = await getDb();
    const events = await listVisibleEvents(db);
    return NextResponse.json({ events }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return dataErrorResponse(error, 'Etkinlikler yüklenemedi');
  }
}
