import Link from 'next/link';
import { FiArrowRight, FiCalendar, FiCheck, FiMapPin, FiUsers } from 'react-icons/fi';
import type { CatalogEvent } from '@/lib/events/catalog';

const CATEGORY: Record<string, string> = {
  'abana-2027': 'Sahil',
  'tanisma-2026': 'Tanışma',
};

const COVERS = [
  'from-grape-300 via-grape-200 to-blush-100',
  'from-sun-300 via-sun-100 to-blush-100',
  'from-mint-400/70 via-mint-100 to-grape-100',
  'from-blush-300 via-blush-100 to-sun-100',
];

function coverFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COVERS[h % COVERS.length];
}

function categoryFor(id: string) {
  return CATEGORY[id] ?? 'Etkinlik';
}

export function EventCard({
  event,
  alreadyIn,
  taken,
  needsPayment = false,
}: {
  event: CatalogEvent & { slug?: string };
  alreadyIn: boolean;
  taken: number;
  needsPayment?: boolean;
}) {
  const seatsLeft = Math.max(0, event.capacity - taken);
  const fill = Math.min(100, Math.round((taken / Math.max(1, event.capacity)) * 100));
  const dateLabel =
    event.startsAt === event.endsAt ? event.startsAt : `${event.startsAt} – ${event.endsAt}`;
  const dayCount = event.days.length;
  const awaitingFee = alreadyIn && needsPayment;

  const statusLabel = alreadyIn
    ? awaitingFee
      ? 'Ödeme bekleniyor'
      : 'Kayıtlısın'
    : event.statusLabel;

  return (
    <li className="group">
      <Link
        href={`/etkinlikler/${encodeURIComponent(event.slug ?? event.id)}`}
        className="relative flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-white shadow-card ring-1 ring-grape-100/60 transition duration-300 hover:-translate-y-1 hover:shadow-pop"
      >
        <div className={`relative h-24 overflow-hidden bg-gradient-to-br ${coverFor(event.slug ?? event.id)}`} aria-hidden>
          <span className="absolute -right-6 -top-8 h-28 w-28 rounded-full bg-white/30" />
          <span className="absolute left-6 top-5 h-10 w-10 rounded-full bg-white/25" />
          <span className="absolute bottom-3 right-20 h-4 w-4 rounded-full bg-white/50" />
        </div>

        <div className="-mt-6 rounded-t-[1.5rem] bg-white px-5 pb-2 pt-5 sm:px-6">
          <div className="relative flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6E56F8]">Kayıt</p>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold shadow-sm ring-1 ${
                awaitingFee
                  ? 'bg-gradient-to-r from-amber-50 to-orange-50 text-amber-800 ring-amber-200'
                  : alreadyIn
                    ? 'bg-gradient-to-r from-emerald-50 to-green-50 text-emerald-700 ring-emerald-200'
                    : event.statusLabel === 'Kayıt açık'
                      ? 'bg-gradient-to-r from-emerald-50 to-lime-50 text-emerald-700 ring-emerald-200'
                      : 'bg-grape-50 text-grape-700 ring-grape-200'
              }`}
            >
              {alreadyIn && !awaitingFee ? <FiCheck className="h-3 w-3" aria-hidden /> : null}
              {statusLabel}
            </span>
          </div>
          <h2 className="mt-2 font-display text-xl font-extrabold tracking-tight text-ink transition group-hover:text-grape-700 sm:text-2xl">
            {event.title}
          </h2>
          <p className="mt-1 text-xs font-medium text-ink-muted">
            {categoryFor(event.slug ?? event.id)} <span className="mx-1 text-grape-200">·</span>{' '}
            {dayCount > 1 ? `${dayCount} gün` : 'Tek gün'}
          </p>
        </div>

        <div className="flex flex-1 flex-col bg-white px-5 pb-5 pt-2 sm:px-6 sm:pb-6">
          <p className="line-clamp-2 text-sm leading-relaxed text-ink-muted">{event.description}</p>

          <div className="mt-4 space-y-2 text-sm text-ink-soft">
            <p className="flex items-center gap-2.5">
              <FiMapPin className="h-4 w-4 shrink-0 text-[#6E56F8]" aria-hidden />
              <span className="truncate">{event.location}</span>
            </p>
            <p className="flex items-center gap-2.5">
              <FiCalendar className="h-4 w-4 shrink-0 text-[#6E56F8]" aria-hidden />
              <span className="truncate">{dateLabel}</span>
            </p>
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <FiUsers className="h-3.5 w-3.5" aria-hidden />
                Kontenjan {event.capacity}
              </span>
              <span className={seatsLeft <= 10 ? 'font-medium text-amber-700' : ''}>
                {seatsLeft === 0 && !alreadyIn ? 'Kontenjan doldu' : `${seatsLeft} kalan`}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-grape-50">
              <div
                className={`h-full rounded-full transition-all ${
                  alreadyIn && !awaitingFee
                    ? 'bg-gradient-to-r from-emerald-400 to-emerald-500'
                    : 'bg-gradient-to-r from-[#6E56F8] to-[#A493FF]'
                }`}
                style={{ width: `${Math.max(fill, taken > 0 ? 6 : 0)}%` }}
              />
            </div>
          </div>

          <span
            className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-3.5 text-sm font-semibold text-white shadow-md transition ${
              awaitingFee
                ? 'bg-sun-500 shadow-sun-500/20 group-hover:brightness-105'
                : alreadyIn
                  ? 'bg-mint-600 shadow-mint-600/20 group-hover:brightness-105'
                  : 'bg-gradient-to-b from-grape-500 to-grape-700 shadow-[0_10px_22px_-8px_rgba(110,86,248,0.6)] group-hover:brightness-105'
            }`}
          >
            {alreadyIn ? 'Kaydıma git' : 'Detayları göster'}
            <FiArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
          </span>
        </div>
      </Link>
    </li>
  );
}
