import Link from "next/link";
import { WaitlistButton } from "@/components/events/WaitlistButton";
import { getDb } from "@/lib/data/db";
import { getEventByIdOrSlug } from "@/lib/data/events-read";
import { listMyWaitlist } from "@/lib/data/waitlist";

/**
 * "Bekleme listem" on Etkinliklerim (WAIT-01): the student's waiting entries with their place in
 * line and a leave button. Renders nothing when the student is not waiting anywhere.
 */
export async function MyWaitlistSection() {
  const db = await getDb();
  const entries = (await listMyWaitlist(db).catch(() => [])).filter(
    (entry) => entry.status === "waiting",
  );
  if (!entries.length) return null;

  const rows = (
    await Promise.all(
      entries.map(async (entry) => {
        const event = await getEventByIdOrSlug(db, entry.eventId).catch(
          () => null,
        );
        return event ? { entry, event } : null;
      }),
    )
  ).filter((row): row is NonNullable<typeof row> => row !== null);
  if (!rows.length) return null;

  return (
    <section className="mb-8" aria-labelledby="waitlist-heading">
      <h2
        id="waitlist-heading"
        className="text-sm font-semibold uppercase tracking-wide text-ink-muted"
      >
        Bekleme listem
      </h2>
      <ul className="mt-3 space-y-3">
        {rows.map(({ entry, event }) => {
          const fee = event.planning?.pricing?.feeAmount;
          return (
            <li
              key={entry.waitlistId}
              className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-grape-100/60"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link
                    href={`/etkinlikler/${encodeURIComponent(event.slug ?? event.id)}`}
                    className="font-semibold text-ink hover:text-grape-700"
                  >
                    {event.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {event.startsAt} · Sırada {entry.waitingTotal} kişi var
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    Yer açılınca kaydın otomatik yapılır
                    {typeof fee === "number" && fee > 0
                      ? ", ödeme için 24 saatin olur."
                      : "."}
                  </p>
                </div>
                <div className="w-full sm:w-56">
                  <WaitlistButton
                    eventId={event.id}
                    dayIds={event.days.map((day) => day.id)}
                    initialPosition={entry.position}
                    compact
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
