import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { AddToCalendar } from '@/components/events/AddToCalendar';
import { ShareEvent } from '@/components/events/ShareEvent';
import { HomeHeader } from '@/components/home/HomeHeader';
import { StudentEventDetail } from '@/components/events/StudentEventDetail';
import { WaitlistButton } from '@/components/events/WaitlistButton';
import { getAppBaseUrl } from '@/lib/app-url';
import { getSiteSession } from '@/lib/auth/get-site-session';
import { APP_NAME } from '@/lib/brand';
import { eventPageUrl } from '@/lib/calendar/links';
import { getDb } from '@/lib/data/db';
import { isLegacyDemo } from '@/lib/data/errors';
import { getEventByIdOrSlug } from '@/lib/data/events-read';
import {
  getStudentProfile,
  isPublicEventStatus,
  isRegistrationOpenFor,
  listMyRegistrations,
} from '@/lib/data/registrations';
import { getMyWaitingEntry } from '@/lib/data/waitlist';

type Props = { params: Promise<{ id: string }> };

export const dynamic = 'force-dynamic';

/** One read per request, shared by generateMetadata and the page. */
const loadPublicEvent = cache(async (id: string) => {
  const db = await getDb();
  const event = await getEventByIdOrSlug(db, decodeURIComponent(id));
  return event && isPublicEventStatus(event) ? { db, event } : null;
});

/** NEXT_PUBLIC_APP_URL, else the origin of this request. */
async function siteBaseUrl(): Promise<string> {
  const configured = getAppBaseUrl();
  if (configured) return configured;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

/** "12 Mayıs 2027 · Abana" (public fields only). */
function whenWhere(event: { startsAt: string; endsAt: string; location: string }): string {
  const when = event.endsAt && event.endsAt !== event.startsAt ? `${event.startsAt} – ${event.endsAt}` : event.startsAt;
  return [when, event.location].filter(Boolean).join(' · ');
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const loaded = await loadPublicEvent(id).catch(() => null);
  if (!loaded) return { title: `Etkinlik bulunamadı · ${APP_NAME}` };
  const { event } = loaded;
  const base = await siteBaseUrl();
  const canonical = eventPageUrl(base, event.slug || event.id);
  const summary = event.description.replace(/\s+/g, ' ').trim();
  const description = [whenWhere(event), summary].filter(Boolean).join(' · ').slice(0, 200);
  return {
    metadataBase: new URL(base),
    title: `${event.title} · ${APP_NAME}`,
    description,
    alternates: { canonical },
    openGraph: { type: 'website', siteName: APP_NAME, locale: 'tr_TR', title: event.title, description, url: canonical },
    twitter: { card: 'summary_large_image', title: event.title, description },
  };
}

export default async function EventDetailPage({ params }: Props) {
  const { id } = await params;
  const loaded = await loadPublicEvent(id);
  if (!loaded) notFound();
  const { db, event } = loaded;
  const pageUrl = eventPageUrl(await siteBaseUrl(), event.slug || event.id);

  const session = await getSiteSession();
  const isStudent = session?.role === 'student';
  const realStudent = isStudent && !isLegacyDemo(session);

  const [mine, profile] = realStudent
    ? await Promise.all([
        listMyRegistrations(db, session.userId).then(
          (rows) => rows.find((row) => row.eventId === event.id && row.status !== 'cancelled') ?? null
        ),
        getStudentProfile(db, session.userId),
      ])
    : [null, null];

  // WAIT-01: a full, open event offers the waitlist to students who are not registered.
  const registrationOpen = isRegistrationOpenFor(event);
  const waitlistOffered = realStudent && !mine && registrationOpen && event.seatsLeft <= 0;
  const waiting = waitlistOffered ? await getMyWaitingEntry(db, event.id).catch(() => null) : null;
  const fee = event.planning?.pricing?.feeAmount;

  return (
    <div className="min-h-[100dvh] bz-canvas px-4 pb-12 pt-[calc(var(--home-chrome-h,4.5rem)+2rem)] text-ink sm:px-8">
      <HomeHeader />
      <div className="mx-auto mb-3 flex w-full max-w-6xl flex-wrap justify-end gap-2">
        <AddToCalendar
          event={{
            title: event.title,
            description: event.description,
            location: event.location,
            startsAtIso: event.startsAtIso,
            endsAtIso: event.endsAtIso,
          }}
          pageUrl={pageUrl}
        />
        <ShareEvent title={event.title} text={whenWhere(event)} url={pageUrl} slug={event.slug || event.id} />
      </div>
      <StudentEventDetail
        event={event}
        seatsLeft={event.seatsLeft}
        registrationOpen={registrationOpen}
        mine={mine}
        ownerName={profile?.fullName || session?.name || 'Katılımcı'}
        isStudent={isStudent}
        studentNo={profile?.studentNo ?? null}
        onFullAction={
          waitlistOffered ? (
            <WaitlistButton
              eventId={event.id}
              dayIds={event.days.map((day) => day.id)}
              initialPosition={waiting?.position ?? null}
              hasFee={typeof fee === 'number' && fee > 0}
            />
          ) : undefined
        }
      />
    </div>
  );
}
