import type { Database } from '@/types/database';
import { STATUS_LABELS, type CatalogEvent } from '@/lib/events/catalog';
import { normalizePlanning } from '@/lib/events/planning';
import { isUuid, type Db } from '@/lib/data/db';

type Tables = Database['public']['Tables'];
type EventRow = Tables['events']['Row'];
type DayRow = Tables['event_days']['Row'];
type ActivityRow = Tables['event_activities']['Row'];
type CheckCardRow = Tables['event_check_cards']['Row'];

/** Every status the database knows, including `draft` and `archived` (admin only, via RLS). */
export type EventStatus = Database['public']['Enums']['event_status'];

/**
 * CatalogEvent as read from Supabase. `status` is widened to the database enum because admins also
 * see `draft` and `archived` events; for everyone else RLS only returns the CatalogEvent statuses.
 */
export type DataCatalogEvent = Omit<CatalogEvent, 'status'> & { status: EventStatus };

export type EventWithCounts = DataCatalogEvent & {
  slug: string;
  feeAmount: number;
  registeredCount: number;
  seatsLeft: number;
};

/** Shape returned by EVENT_SELECT. */
export type EventRowWithChildren = EventRow & {
  event_days: Pick<DayRow, 'id' | 'title' | 'day_date' | 'sort_order'>[] | null;
  event_activities:
    | Pick<ActivityRow, 'id' | 'event_day_id' | 'title' | 'starts_at' | 'starts_at_label' | 'sort_order'>[]
    | null;
  event_check_cards: Pick<CheckCardRow, 'id' | 'name' | 'sort_order'>[] | null;
};

export const EVENT_SELECT =
  '*, event_days(id, title, day_date, sort_order), event_activities(id, event_day_id, title, starts_at, starts_at_label, sort_order), event_check_cards(id, name, sort_order)';

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  ...STATUS_LABELS,
  draft: 'Taslak',
  archived: 'Arşiv',
};

export const EVENT_TIME_ZONE = 'Europe/Istanbul';

/**
 * Turkish long date ("12 Mayıs 2027") in Istanbul time. Unlike `formatTrDate` in catalog.ts this does
 * not depend on the server's time zone (Vercel runs in UTC, which would shift `…T00:00:00+03:00` a day back).
 */
export function formatTrDateIstanbul(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: EVENT_TIME_ZONE,
  });
}

/** "HH:mm" in Istanbul time. */
function formatTimeIstanbul(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: EVENT_TIME_ZONE });
}

/** `event_days.day_date` (calendar date in Istanbul) → ISO at local midnight. */
export function dayDateToIso(dayDate: string): string {
  return `${dayDate.slice(0, 10)}T00:00:00+03:00`;
}

function bySortOrder<T extends { sort_order: number }>(rows: T[] | null | undefined): T[] {
  return [...(rows ?? [])].sort((a, b) => a.sort_order - b.sort_order);
}

/** Map an `events` row with nested days, activities and check cards to the UI shape. */
export function toCatalogEvent(row: EventRowWithChildren): DataCatalogEvent {
  const days = bySortOrder(row.event_days).map((day, index) => {
    const dateIso = dayDateToIso(day.day_date);
    return {
      id: day.id,
      label: day.title?.trim() || `Gün ${index + 1}`,
      date: formatTrDateIstanbul(dateIso),
      dateIso,
    };
  });

  const dayOrder = new Map(days.map((day, index) => [day.id, index]));
  const activities = bySortOrder(row.event_activities)
    .map((activity, index) => ({ activity, index }))
    .sort((a, b) => {
      const da = dayOrder.get(a.activity.event_day_id ?? '') ?? Number.MAX_SAFE_INTEGER;
      const dbi = dayOrder.get(b.activity.event_day_id ?? '') ?? Number.MAX_SAFE_INTEGER;
      return da - dbi || a.index - b.index;
    })
    .map(({ activity }) => ({
      id: activity.id,
      dayId: activity.event_day_id ?? '',
      title: activity.title,
      startsAt:
        activity.starts_at_label?.trim() ||
        (activity.starts_at ? formatTimeIstanbul(activity.starts_at) : '') ||
        undefined,
    }));

  const checkCards = bySortOrder(row.event_check_cards).map((card) => ({ id: card.id, name: card.name }));

  // Columns are the source of truth for money; planning.pricing is display data.
  const planning = normalizePlanning(row.planning);
  const fee = Number(row.fee_amount) || 0;
  planning.pricing.feeAmount = fee > 0 ? fee : planning.pricing.feeAmount === null ? null : 0;
  planning.pricing.paymentIban = (row.payment_iban ?? '').toUpperCase().replace(/\s+/g, ' ').trim();

  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    location: row.location ?? '',
    startsAt: formatTrDateIstanbul(row.starts_at),
    endsAt: formatTrDateIstanbul(row.ends_at),
    startsAtIso: row.starts_at,
    endsAtIso: row.ends_at,
    capacity: row.capacity ?? 0,
    status: row.status,
    statusLabel: EVENT_STATUS_LABELS[row.status] ?? row.status,
    registrationDeadlineIso: row.registration_deadline ?? '',
    assignedToStaff: false, // deprecated: staff assignment lives in event_staff
    registrationPrefix: row.registration_prefix,
    days,
    activities,
    planning,
    checkCards,
  };
}

function withCounts(row: EventRowWithChildren, counts: Map<string, number>): EventWithCounts {
  const event = toCatalogEvent(row);
  const registeredCount = counts.get(row.id) ?? 0;
  return {
    ...event,
    slug: row.slug,
    feeAmount: Number(row.fee_amount) || 0,
    registeredCount,
    seatsLeft: Math.max(0, event.capacity - registeredCount),
  };
}

/**
 * Seat counts for many events in one RPC call. The RPC only counts public events, so drafts and
 * archived events read as 0.
 */
async function seatCounts(db: Db, ids: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (ids.length === 0) return counts;
  const { data, error } = await db.rpc('event_seat_counts', { p_event_ids: ids });
  if (error) throw error;
  for (const row of data ?? []) counts.set(row.event_id, Number(row.registered_count) || 0);
  return counts;
}

/** Events the current user may see (RLS decides), ordered by start time. Throws the PostgrestError on failure. */
export async function listVisibleEvents(db: Db): Promise<EventWithCounts[]> {
  const { data, error } = await db
    .from('events')
    .select(EVENT_SELECT)
    .order('starts_at', { ascending: true })
    .order('sort_order', { referencedTable: 'event_days', ascending: true })
    .order('sort_order', { referencedTable: 'event_activities', ascending: true })
    .order('sort_order', { referencedTable: 'event_check_cards', ascending: true });
  if (error) throw error;
  const rows = (data ?? []) as unknown as EventRowWithChildren[];
  const counts = await seatCounts(
    db,
    rows.map((row) => row.id)
  );
  return rows.map((row) => withCounts(row, counts));
}

/** One event by UUID or slug, or null when it does not exist or RLS hides it. */
export async function getEventByIdOrSlug(db: Db, idOrSlug: string): Promise<EventWithCounts | null> {
  const key = idOrSlug.trim();
  if (!key) return null;
  const query = db
    .from('events')
    .select(EVENT_SELECT)
    .order('sort_order', { referencedTable: 'event_days', ascending: true })
    .order('sort_order', { referencedTable: 'event_activities', ascending: true })
    .order('sort_order', { referencedTable: 'event_check_cards', ascending: true });
  const { data, error } = await (isUuid(key) ? query.eq('id', key) : query.eq('slug', key)).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as EventRowWithChildren;
  const counts = await seatCounts(db, [row.id]);
  return withCounts(row, counts);
}
