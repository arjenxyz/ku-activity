import { notFound } from 'next/navigation';
import { HomeHeader } from '@/components/home/HomeHeader';
import { StudentEventDetail } from '@/components/events/StudentEventDetail';
import { WaitlistButton } from '@/components/events/WaitlistButton';
import { getSiteSession } from '@/lib/auth/get-site-session';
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

export default async function EventDetailPage({ params }: Props) {
  const { id } = await params;
  const db = await getDb();
  const event = await getEventByIdOrSlug(db, decodeURIComponent(id));
  if (!event || !isPublicEventStatus(event)) notFound();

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
