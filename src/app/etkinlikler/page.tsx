import { EventsDiscover } from '@/components/events/EventsDiscover';
import { HomeHeader } from '@/components/home/HomeHeader';
import { HomeFooter } from '@/components/home/HomeFooter';
import { getSiteSession } from '@/lib/auth/get-site-session';
import { getDb } from '@/lib/data/db';
import { isLegacyDemo } from '@/lib/data/errors';
import { listVisibleEvents } from '@/lib/data/events-read';
import { listMyRegistrations, onlyPublicEvents } from '@/lib/data/registrations';
import { logServerError } from '@/lib/safe-api-error';

export const dynamic = 'force-dynamic';

export default async function EventsPage() {
  const session = await getSiteSession();
  const isStudent = session?.role === 'student';
  const db = await getDb();

  const [events, myRegs] = await Promise.all([
    listVisibleEvents(db).catch((error) => {
      logServerError('etkinlikler', error);
      return [];
    }),
    isStudent && !isLegacyDemo(session)
      ? listMyRegistrations(db, session.userId).catch((error) => {
          logServerError('etkinlikler', error);
          return [];
        })
      : Promise.resolve([]),
  ]);

  const initialMine: Record<string, { needsPayment: boolean }> = {};
  for (const row of myRegs) {
    if (row.status === 'cancelled') continue;
    initialMine[row.eventId] = { needsPayment: row.needsPayment };
  }

  return (
    <div className="bz-canvas relative flex min-h-[100dvh] flex-col overflow-hidden px-4 pt-[calc(var(--home-chrome-h,4.5rem)+2.5rem)] text-ink sm:px-8">
      <HomeHeader />
      <div className="relative mx-auto w-full max-w-5xl flex-1 pb-12">
        <EventsDiscover initialEvents={onlyPublicEvents(events)} initialMine={initialMine} />
      </div>
      <HomeFooter />
    </div>
  );
}
