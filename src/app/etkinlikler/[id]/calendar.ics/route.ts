import { NextResponse } from 'next/server';
import { getAppBaseUrl } from '@/lib/app-url';
import { buildEventIcs, icsFileName } from '@/lib/calendar/ics';
import { eventPageUrl } from '@/lib/calendar/links';
import { getDb } from '@/lib/data/db';
import { dataErrorResponse } from '@/lib/data/errors';
import { getEventByIdOrSlug } from '@/lib/data/events-read';
import { isPublicEventStatus } from '@/lib/data/registrations';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

/** Public .ics download for one published event. Drafts, archived and missing events are 404. */
export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const db = await getDb();
    const event = await getEventByIdOrSlug(db, decodeURIComponent(id));
    if (!event || !isPublicEventStatus(event)) {
      return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    const base = getAppBaseUrl() || new URL(request.url).origin;
    const url = eventPageUrl(base, event.slug || event.id);
    const body = buildEventIcs(event, { url });
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="${icsFileName(event.slug || event.id)}"`,
        'Cache-Control': 'public, max-age=300, s-maxage=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return dataErrorResponse(error, 'Takvim dosyası hazırlanamadı');
  }
}
