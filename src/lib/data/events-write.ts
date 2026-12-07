import type { Json } from '@/types/database';
import { slugifyEventId } from '@/lib/events/catalog';
import { normalizePlanning } from '@/lib/events/planning';
import { isUuid, type Db } from '@/lib/data/db';
import { EVENT_TIME_ZONE, type EventStatus } from '@/lib/data/events-read';

/** Request body of POST/PATCH /api/admin/events (what AdminEventForm sends). */
export type AdminEventBody = {
  id?: unknown;
  title?: unknown;
  description?: unknown;
  location?: unknown;
  startsAtIso?: unknown;
  endsAtIso?: unknown;
  capacity?: unknown;
  status?: unknown;
  registrationDeadlineIso?: unknown;
  registrationPrefix?: unknown;
  days?: unknown;
  activities?: unknown;
  planning?: unknown;
  checkCards?: unknown;
};

/** Payload of `admin_save_event(p_event_id, p_payload)` (migration 007). */
export type SaveEventPayload = {
  slug?: string;
  title: string;
  description: string;
  location: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  status: EventStatus;
  registration_deadline: string | null;
  registration_prefix: string;
  fee_amount: number;
  payment_iban: string;
  planning: Json;
  days: Array<{ id?: string; title: string; day_date: string; sort_order: number }>;
  activities: Array<{ id?: string; day_index: number; title: string; starts_at_label: string | null; sort_order: number }>;
  check_cards: Array<{ id?: string; name: string; sort_order: number }>;
};

export const EVENT_STATUSES: readonly EventStatus[] = [
  'draft',
  'published',
  'registration_open',
  'registration_closed',
  'completed',
  'archived',
];

export const EVENT_LIMITS = {
  title: 200,
  description: 2000,
  location: 300,
  capacityMin: 1,
  capacityMax: 10_000,
  feeMax: 100_000,
  maxDays: 60,
  maxActivities: 300,
  maxCheckCards: 20,
  itemText: 200,
} as const;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function optionalId(value: unknown): string | undefined {
  return typeof value === 'string' && isUuid(value) ? value : undefined;
}

function isoOrNull(value: unknown): string | null {
  const text = str(value);
  if (!text) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function isEventStatus(value: unknown): value is EventStatus {
  return typeof value === 'string' && (EVENT_STATUSES as readonly string[]).includes(value);
}

const ISTANBUL_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: EVENT_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Calendar date (YYYY-MM-DD) in Istanbul for an ISO timestamp. A plain date (`2027-05-12`) is kept as is.
 * Never slice a UTC ISO string: 00:30 in Istanbul is 21:30 UTC of the day before.
 */
export function istanbulDate(value: string): string | null {
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return null;
  return ISTANBUL_DATE.format(date);
}

const TR_ASCII: Record<string, string> = { Ç: 'C', Ğ: 'G', İ: 'I', I: 'I', Ö: 'O', Ş: 'S', Ü: 'U' };

/** Upper-case, Turkish letters folded to ASCII, spaces removed: "çay-2027" → "CAY-2027". */
export function normalizePrefix(value: unknown): string {
  return str(value)
    .toLocaleUpperCase('tr-TR')
    .replace(/[ÇĞİIÖŞÜ]/g, (ch) => TR_ASCII[ch] ?? ch)
    .replace(/\s+/g, '');
}

/** Map and validate the admin form body to the RPC payload (without slug). Errors are Turkish. */
export function toSavePayload(body: AdminEventBody | null): ValidationResult<SaveEventPayload> {
  const b = body ?? {};
  const fail = (error: string): ValidationResult<SaveEventPayload> => ({ ok: false, error });

  const title = str(b.title);
  if (!title) return fail('Etkinlik adı gerekli');
  if (title.length > EVENT_LIMITS.title) return fail(`Etkinlik adı en fazla ${EVENT_LIMITS.title} karakter olabilir`);
  const description = str(b.description);
  if (description.length > EVENT_LIMITS.description) {
    return fail(`Açıklama en fazla ${EVENT_LIMITS.description} karakter olabilir`);
  }
  const location = str(b.location);
  if (!location) return fail('Konum gerekli');
  if (location.length > EVENT_LIMITS.location) return fail(`Konum en fazla ${EVENT_LIMITS.location} karakter olabilir`);

  const startsAt = isoOrNull(b.startsAtIso);
  const endsAt = isoOrNull(b.endsAtIso);
  if (!startsAt || !endsAt) return fail('Başlangıç ve bitiş tarihi gerekli');
  if (new Date(endsAt) < new Date(startsAt)) return fail('Bitiş tarihi başlangıçtan önce olamaz');

  const capacity = Number(b.capacity);
  if (!Number.isInteger(capacity) || capacity < EVENT_LIMITS.capacityMin || capacity > EVENT_LIMITS.capacityMax) {
    return fail(`Kontenjan ${EVENT_LIMITS.capacityMin} ile ${EVENT_LIMITS.capacityMax.toLocaleString('tr-TR')} arasında olmalı`);
  }

  const status: EventStatus = b.status === undefined || b.status === '' ? 'registration_open' : (b.status as EventStatus);
  if (!isEventStatus(status)) return fail('Geçersiz durum');

  const registrationDeadline = isoOrNull(b.registrationDeadlineIso) ?? startsAt;

  const prefix = normalizePrefix(b.registrationPrefix);
  if (!/^[A-Z0-9](?:[A-Z0-9-]{0,8}[A-Z0-9])$/.test(prefix)) {
    return fail('Kayıt öneki 2-10 karakter olmalı (büyük harf, rakam ve tire)');
  }

  const planning = normalizePlanning(b.planning);
  const feeRaw = planning.pricing.feeAmount;
  const fee = feeRaw === null || feeRaw === undefined ? 0 : Number(feeRaw);
  if (!Number.isFinite(fee) || fee < 0 || fee > EVENT_LIMITS.feeMax) {
    return fail(`Ücret 0 ile ${EVENT_LIMITS.feeMax.toLocaleString('tr-TR')} TL arasında olmalı`);
  }
  const paymentIban = (planning.pricing.paymentIban ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (paymentIban.length > 50) return fail('IBAN geçersiz');

  const rawDays = Array.isArray(b.days) ? b.days : [];
  if (rawDays.length < 1) return fail('En az bir program günü gerekli');
  if (rawDays.length > EVENT_LIMITS.maxDays) return fail('Çok fazla program günü');
  const days: SaveEventPayload['days'] = [];
  // event_days has UNIQUE (event_id, day_date): two days on one date would fail in the RPC as a vague INVALID_INPUT.
  const dayIndexByDate = new Map<string, number>();
  for (const [index, raw] of rawDays.entries()) {
    const item = (raw ?? {}) as { id?: unknown; label?: unknown; dateIso?: unknown };
    const dayDate = istanbulDate(str(item.dateIso) || startsAt);
    if (!dayDate) return fail(`${index + 1}. günün tarihi geçersiz`);
    const sameDay = dayIndexByDate.get(dayDate);
    if (sameDay !== undefined) {
      return fail(`${sameDay + 1}. gün ile ${index + 1}. gün aynı tarihte. Her program gününe farklı bir tarih ver.`);
    }
    dayIndexByDate.set(dayDate, index);
    const label = str(item.label).slice(0, EVENT_LIMITS.itemText) || `Gün ${index + 1}`;
    const id = optionalId(item.id);
    days.push({ ...(id ? { id } : {}), title: label, day_date: dayDate, sort_order: index });
  }

  const rawActivities = Array.isArray(b.activities) ? b.activities : [];
  if (rawActivities.length > EVENT_LIMITS.maxActivities) return fail('Çok fazla aktivite');
  const activities: SaveEventPayload['activities'] = [];
  for (const raw of rawActivities) {
    const item = (raw ?? {}) as { id?: unknown; dayIndex?: unknown; title?: unknown; startsAt?: unknown };
    const activityTitle = str(item.title);
    if (!activityTitle) continue;
    if (activityTitle.length > EVENT_LIMITS.itemText) return fail('Aktivite adı çok uzun');
    const dayIndex = Number(item.dayIndex ?? 0);
    if (!Number.isInteger(dayIndex) || dayIndex < 0 || dayIndex >= days.length) {
      return fail('Aktivite geçersiz bir güne bağlı');
    }
    const id = optionalId(item.id);
    activities.push({
      ...(id ? { id } : {}),
      day_index: dayIndex,
      title: activityTitle,
      starts_at_label: str(item.startsAt).slice(0, 20) || null,
      sort_order: activities.length,
    });
  }

  const rawCards = Array.isArray(b.checkCards) ? b.checkCards : [];
  if (rawCards.length > EVENT_LIMITS.maxCheckCards) return fail('Çok fazla geçiş kartı');
  const checkCards: SaveEventPayload['check_cards'] = [];
  for (const raw of rawCards) {
    const item = (raw ?? {}) as { id?: unknown; name?: unknown };
    const name = str(item.name);
    if (!name) continue;
    if (name.length > EVENT_LIMITS.itemText) return fail('Geçiş kartı adı çok uzun');
    const id = optionalId(item.id);
    checkCards.push({ ...(id ? { id } : {}), name, sort_order: checkCards.length });
  }

  // Columns are the source of truth for money; keep planning.pricing in step for display.
  planning.pricing.feeAmount = feeRaw === null ? null : fee;
  planning.pricing.paymentIban = paymentIban;

  return {
    ok: true,
    value: {
      title,
      description,
      location,
      starts_at: startsAt,
      ends_at: endsAt,
      capacity,
      status,
      registration_deadline: registrationDeadline,
      registration_prefix: prefix,
      fee_amount: fee,
      payment_iban: paymentIban,
      planning: planning as unknown as Json,
      days,
      activities,
      check_cards: checkCards,
    },
  };
}

/** `base` if free, otherwise `base-2`, `base-3`… (admins see every event through RLS). */
export async function uniqueSlug(db: Db, base: string): Promise<string> {
  const { data, error } = await db.from('events').select('slug').like('slug', `${base}%`).limit(1000);
  if (error) throw error;
  const taken = new Set((data ?? []).map((row) => row.slug));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export type SaveEventResult = ValidationResult<{ id: string }>;

/**
 * Create (`id === null`) or update an event with its days, activities and check cards in one RPC.
 * Validation problems come back as `{ ok: false, error }`; database errors (FEE_LOCKED, IN_USE…) are thrown
 * for `dataErrorResponse`.
 */
export async function saveEvent(db: Db, id: string | null, body: AdminEventBody | null): Promise<SaveEventResult> {
  const mapped = toSavePayload(body);
  if (!mapped.ok) return mapped;
  const payload: SaveEventPayload = { ...mapped.value };
  if (id === null) payload.slug = await uniqueSlug(db, slugifyEventId(payload.title));

  const { data, error } = await db.rpc('admin_save_event', {
    p_event_id: id as string,
    p_payload: payload as unknown as Json,
  });
  if (error) throw error;
  return { ok: true, value: { id: String(data) } };
}

/** Status-only change from the list dropdown (one row of one table: RLS lets admins update it). */
export async function setEventStatus(db: Db, id: string, status: EventStatus): Promise<boolean> {
  const { data, error } = await db.from('events').update({ status }).eq('id', id).select('id').maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

/** Delete through `admin_delete_event` (refuses with HAS_PAYMENTS once money was collected). */
export async function deleteEvent(db: Db, id: string): Promise<void> {
  const { error } = await db.rpc('admin_delete_event', { p_event_id: id });
  if (error) throw error;
}
