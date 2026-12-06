'use client';

import { useCallback, useEffect, useState } from 'react';
import { EventCard } from '@/components/events/EventCard';
import type { CatalogEvent } from '@/lib/events/catalog';

type DiscoverEvent = CatalogEvent & {
  slug?: string;
  registeredCount?: number;
};

const PUBLIC_STATUSES = new Set(['published', 'registration_open', 'registration_closed', 'completed']);

/** Refresh interval: seat counts change slowly; each refresh costs two Supabase reads (free tier). */
const REFRESH_MS = 30_000;

type MineMap = Record<string, { needsPayment: boolean }>;

export function EventsDiscover({
  initialEvents,
  initialMine,
}: {
  initialEvents: DiscoverEvent[];
  initialMine: MineMap;
}) {
  const [events, setEvents] = useState(initialEvents);
  const [mine, setMine] = useState(initialMine);

  const refresh = useCallback(async () => {
    try {
      const [eventsRes, regsRes] = await Promise.all([
        fetch('/api/events', { cache: 'no-store' }),
        fetch('/api/registrations', { cache: 'no-store' }).catch(() => null),
      ]);
      const eventsPayload = (await eventsRes.json().catch(() => null)) as {
        events?: DiscoverEvent[];
      } | null;
      if (eventsRes.ok && eventsPayload?.events) {
        // Admins also receive drafts from /api/events; this page lists public events only.
        setEvents(eventsPayload.events.filter((event) => PUBLIC_STATUSES.has(event.status)));
      }

      if (regsRes?.ok) {
        const regsPayload = (await regsRes.json().catch(() => null)) as {
          registrations?: Array<{
            eventId: string;
            status?: string;
            needsPayment?: boolean;
          }>;
        } | null;
        const next: MineMap = {};
        for (const row of regsPayload?.registrations ?? []) {
          if (row.status === 'cancelled') continue;
          next[row.eventId] = { needsPayment: Boolean(row.needsPayment) };
        }
        setMine(next);
      }
    } catch {
      // keep last good snapshot
    }
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, REFRESH_MS);
    const onFocus = () => void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  return (
    <>
      <header className="mx-auto max-w-lg text-center">
        <p className="bz-chip">🎈 Keşfet</p>
        <h1 className="bz-heading mt-4 text-4xl sm:text-5xl">Etkinlikler</h1>
        <p className="mt-3 text-sm font-medium leading-relaxed text-ink-muted">
          Şu an yayında {events.length} etkinlik var. Beğendiğini seç, yerini kap.
        </p>
      </header>
      <ul className="mt-12 grid gap-6 sm:grid-cols-2">
        {events.length === 0 ? (
          <li className="col-span-full rounded-[1.75rem] border-2 border-dashed border-grape-200 bg-white/70 px-5 py-12 text-center text-sm text-ink-muted">
            Şu an yayında etkinlik yok. Yakında yenileri gelir, takipte kal! 💜
          </li>
        ) : (
          events.map((event) => {
            const my = mine[event.id];
            return (
              <EventCard
                key={event.id}
                event={event}
                alreadyIn={Boolean(my)}
                needsPayment={my?.needsPayment ?? false}
                taken={event.registeredCount ?? 0}
              />
            );
          })
        )}
      </ul>
    </>
  );
}
