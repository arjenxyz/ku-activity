import { EventsDiscover } from '@/components/events/EventsDiscover';
import { HomeHeader } from '@/components/home/HomeHeader';
import { HomeFooter } from '@/components/home/HomeFooter';
import { getSiteSession } from '@/lib/auth/get-site-session';
import { listCatalogEvents } from '@/lib/events/catalog-store';
import {
  listRegistrationsForEvent,
  listRegistrationsForOwner,
} from '@/lib/demo/registrations-store';
import { presentRegistration } from '@/lib/registrations/present';

export const dynamic = 'force-dynamic';

export default async function EventsPage() {
  const session = await getSiteSession();
  const isStudent = session?.role === 'student';
  const myRegs = isStudent
    ? listRegistrationsForOwner(session.userId).filter((row) => row.status !== 'cancelled')
    : [];
  const initialMine: Record<string, { needsPayment: boolean }> = {};
  for (const row of myRegs) {
    initialMine[row.eventId] = { needsPayment: presentRegistration(row).needsPayment };
  }

  const initialEvents = listCatalogEvents().map((event) => ({
    ...event,
    registeredCount: listRegistrationsForEvent(event.id).length,
  }));

  return (
    <div className="bz-canvas relative flex min-h-[100dvh] flex-col overflow-hidden px-4 pt-[calc(var(--home-chrome-h,4.5rem)+2.5rem)] text-ink sm:px-8">
      <HomeHeader />
      <div className="relative mx-auto w-full max-w-5xl flex-1 pb-12">
        <EventsDiscover initialEvents={initialEvents} initialMine={initialMine} />
      </div>
      <HomeFooter />
    </div>
  );
}
