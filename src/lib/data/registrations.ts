import { NextResponse } from 'next/server';
import type { Json } from '@/types/database';
import { decryptCheckinToken, generateCheckinToken, generateManualCode } from '@/lib/checkin-token';
import { normalizeCheckCards, type CatalogEventStatus } from '@/lib/events/catalog';
import { isUuid, type Db } from '@/lib/data/db';
import { dataErrorMessage, dataErrorResponse, toDataErrorCode, type DataErrorBody, type DataErrorCode } from '@/lib/data/errors';
import {
  isFeeCleared,
  paymentOf,
  presentRegistration,
  type PresentedRegistration,
  type RegistrationRecord,
} from '@/lib/registrations/present';

/**
 * Everything `presentRegistration` needs, in one query. Token columns are deliberately absent.
 * `event:events(*)` keeps columns added later (for example AUTO-01's `payment_deadline_hours`).
 */
export const REGISTRATION_SELECT =
  'id, event_id, profile_id, registration_no, logistics, manual_code, status, check_card_index, cancelled_at, registered_at, ' +
  'event:events(*, event_days(id, title, day_date, sort_order)), ' +
  'registration_selections(event_day_id, event_activity_id), ' +
  'payment:payments(id, payment_code, status, note, amount_due, amount_paid, payment_claims(id, status)), ' +
  'checkin_scans(event_day_id, scanned_at)';

/**
 * Status codes this task uses differently from errors.ts (the spec answers a closed registration
 * with 400). Texts always come from the shared i18n table (`dataErrorMessage`), so the client can
 * show them in Turkish or English from the `code` field.
 */
const REGISTRATION_STATUS: Partial<Record<DataErrorCode, number>> = {
  REGISTRATION_CLOSED: 400,
};

/** `dataErrorResponse` with the registration status codes above. */
export function registrationErrorResponse(error: unknown, fallback: string): NextResponse<DataErrorBody> {
  const code = toDataErrorCode(error);
  const status = code ? REGISTRATION_STATUS[code] : undefined;
  if (code && status) {
    return NextResponse.json({ error: dataErrorMessage(code), code }, { status });
  }
  return dataErrorResponse(error, fallback);
}

// ---------------------------------------------------------------------------
// Body validation
// ---------------------------------------------------------------------------

export type RegistrationInput = {
  eventId: string;
  dayIds: string[];
  activityIds: string[];
  logistics: { transport?: string; meal?: string; note?: string };
};

const MAX_IDS = 50;

function cleanIds(value: unknown): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_IDS) return null;
  const ids = value.filter((item) => typeof item === 'string' && item.trim()).map((item) => (item as string).trim());
  if (ids.some((id) => !isUuid(id))) return null;
  return [...new Set(ids)];
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim().slice(0, max);
  return text || undefined;
}

/** Validates the POST body. Returns the cleaned input or a Turkish error with its status. */
export function parseRegistrationBody(
  body: unknown
): { ok: true; input: RegistrationInput } | { ok: false; status: number; error: string } {
  const o = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  const eventId = typeof o?.eventId === 'string' ? o.eventId.trim() : '';
  if (!eventId) return { ok: false, status: 400, error: 'Etkinlik seçilmedi' };
  if (eventId.length > 200) return { ok: false, status: 400, error: 'Etkinlik bulunamadı' };
  const dayIds = cleanIds(o?.dayIds);
  if (!dayIds) return { ok: false, status: 400, error: 'Geçersiz gün' };
  const activityIds = cleanIds(o?.activityIds);
  if (!activityIds) return { ok: false, status: 400, error: 'Geçersiz aktivite' };
  const raw = o?.logistics && typeof o.logistics === 'object' ? (o.logistics as Record<string, unknown>) : {};
  return {
    ok: true,
    input: {
      eventId,
      dayIds,
      activityIds,
      logistics: {
        transport: cleanText(raw.transport, 40),
        meal: cleanText(raw.meal, 40),
        note: cleanText(raw.note, 500),
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/** The caller's registrations, newest first. RLS already limits rows to the owner (or admin). */
export async function listMyRegistrations(db: Db, userId: string): Promise<PresentedRegistration[]> {
  const { data, error } = await db
    .from('event_registrations')
    .select(REGISTRATION_SELECT)
    .eq('profile_id', userId)
    .order('registered_at', { ascending: false });
  if (error) throw error;
  const now = new Date();
  return ((data ?? []) as unknown as RegistrationRecord[]).map((row) => presentRegistration(row, now));
}

/** One registration with everything `presentRegistration` needs, or null (missing, hidden or bad id). */
export async function getRegistrationRecord(db: Db, id: string): Promise<RegistrationRecord | null> {
  if (!isUuid(id)) return null;
  const { data, error } = await db.from('event_registrations').select(REGISTRATION_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  return (data as unknown as RegistrationRecord | null) ?? null;
}

/** Owner or admin may read; anyone else gets "not found" (no existence leak). */
export function canReadRegistration(record: RegistrationRecord, user: { userId: string; role: string }) {
  return record.profile_id === user.userId || user.role === 'admin';
}

/** Student number and name for the event detail page (replaces the demo profile). */
export async function getStudentProfile(
  db: Db,
  userId: string
): Promise<{ fullName: string | null; studentNo: string | null } | null> {
  if (!isUuid(userId)) return null;
  const { data, error } = await db.from('profiles').select('full_name, student_no').eq('id', userId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as { full_name: string | null; student_no: string | null };
  return { fullName: row.full_name, studentNo: row.student_no };
}

// ---------------------------------------------------------------------------
// Writes (RPCs only)
// ---------------------------------------------------------------------------

function isUniqueViolation(error: unknown) {
  return Boolean(error && typeof error === 'object' && (error as { code?: unknown }).code === '23505');
}

/**
 * Registers the signed-in student through `register_for_event` (capacity, deadline and duplicate
 * rules are enforced there under a row lock). A unique collision on the generated manual code or
 * token is retried once with fresh values. Throws the RPC error on failure.
 */
export async function registerForEvent(
  db: Db,
  eventUuid: string,
  input: Omit<RegistrationInput, 'eventId'>
): Promise<RegistrationRecord> {
  const logistics = Object.fromEntries(
    Object.entries(input.logistics).filter(([, value]) => value !== undefined)
  ) as Json;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { tokenHash, tokenEncrypted } = generateCheckinToken();
    const { data, error } = await db.rpc('register_for_event', {
      p_event_id: eventUuid,
      p_day_ids: input.dayIds,
      p_activity_ids: input.activityIds,
      p_logistics: logistics,
      p_token_hash: tokenHash,
      p_token_encrypted: tokenEncrypted,
      p_manual_code: generateManualCode(),
    });
    if (!error) {
      const row = data as unknown as { id?: string } | null;
      const record = row?.id ? await getRegistrationRecord(db, row.id) : null;
      if (!record) throw new Error('registration created but not readable');
      return record;
    }
    lastError = error;
    if (!isUniqueViolation(error)) break;
  }
  throw lastError;
}

/** Event UUID for a UUID or slug, or null when it does not exist or RLS hides it. */
export async function resolveEventId(db: Db, idOrSlug: string): Promise<string | null> {
  const key = idOrSlug.trim();
  if (!key) return null;
  if (isUuid(key)) return key;
  const { data, error } = await db.from('events').select('id').eq('slug', key).maybeSingle();
  if (error) throw error;
  return (data as { id: string } | null)?.id ?? null;
}

/** Cancels through `cancel_registration` (deadline and payment lock are checked there). */
export async function cancelRegistration(db: Db, id: string): Promise<void> {
  const { error } = await db.rpc('cancel_registration', { p_registration_id: id });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// QR pass
// ---------------------------------------------------------------------------

type TokenRecord = Pick<
  RegistrationRecord,
  'id' | 'event_id' | 'profile_id' | 'registration_no' | 'manual_code' | 'status' | 'check_card_index' | 'payment'
> & {
  checkin_token_encrypted: string | null;
  event: { id: string; fee_amount: number | string | null; event_check_cards: Array<{ id: string; name: string; sort_order: number }> | null } | null;
};

const TOKEN_SELECT =
  'id, event_id, profile_id, registration_no, manual_code, status, check_card_index, checkin_token_encrypted, ' +
  'event:events(id, fee_amount, event_check_cards(id, name, sort_order)), payment:payments(id, status)';

export type TokenResult =
  | { ok: true; body: TokenBody }
  | { ok: false; status: number; error: string };

export type TokenBody = {
  token: string | null;
  registrationId: string;
  registrationNo: string;
  manualCode: string | null;
  eventId: string;
  checkCard: { index: number; total: number; completed: boolean; name: string | null; id: string | null };
};

/**
 * Registrations created by the waitlist (migration 015) have no QR token yet: the database cannot
 * encrypt with CHECKIN_TOKEN_SECRET. The first time the pass is opened a fresh token is stored via
 * `issue_checkin_token` (only while none exists); if another tab won the race, its token is read back.
 */
async function issueMissingToken(db: Db, registrationId: string): Promise<string> {
  const { tokenHash, tokenEncrypted } = generateCheckinToken();
  const { data, error } = await db.rpc('issue_checkin_token', {
    p_registration_id: registrationId,
    p_token_hash: tokenHash,
    p_token_encrypted: tokenEncrypted,
  });
  if (error) throw error;
  if (data === true) return tokenEncrypted;
  const { data: again, error: readError } = await db
    .from('event_registrations')
    .select('checkin_token_encrypted')
    .eq('id', registrationId)
    .maybeSingle();
  if (readError) throw readError;
  const stored = (again as { checkin_token_encrypted: string | null } | null)?.checkin_token_encrypted;
  if (!stored) throw new Error('registration has no encrypted token');
  return stored;
}

/**
 * The QR token for the owner (or an admin), only for a confirmed registration whose fee is paid or
 * waived. Card progress comes from `check_card_index` and the event's check cards.
 */
export async function getRegistrationToken(
  db: Db,
  id: string,
  user: { userId: string; role: string },
  expectedEventId?: string | null
): Promise<TokenResult> {
  const notFound = { ok: false as const, status: 404, error: 'Kayıt bulunamadı' };
  if (!isUuid(id)) return notFound;
  const { data, error } = await db.from('event_registrations').select(TOKEN_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  const row = data as unknown as TokenRecord | null;
  if (!row || (row.profile_id !== user.userId && user.role !== 'admin')) return notFound;
  if (expectedEventId && expectedEventId !== row.event_id) {
    return { ok: false, status: 400, error: 'Bu QR bu etkinliğe ait değil' };
  }
  if (row.status !== 'confirmed') return { ok: false, status: 400, error: 'Bu kayıt için QR yok' };

  const feeInput = {
    payment: paymentOf(row) as RegistrationRecord['payment'],
    event: row.event ? ({ fee_amount: row.event.fee_amount } as RegistrationRecord['event']) : null,
  } as RegistrationRecord;
  if (!isFeeCleared(feeInput)) {
    return { ok: false, status: 403, error: 'Ücret onayı verilmeden geçiş kartı açılamaz' };
  }

  // Same order as record_checkin: sort_order, then id.
  const sorted = [...(row.event?.event_check_cards ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)
  );
  const cards = normalizeCheckCards(row.event_id, sorted);
  const index = Math.min(Math.max(0, row.check_card_index ?? 0), cards.length);
  const completed = index >= cards.length;
  const current = completed ? null : (cards[index] ?? null);

  let token: string | null = null;
  if (!completed) {
    const encrypted = row.checkin_token_encrypted ?? (await issueMissingToken(db, row.id));
    token = decryptCheckinToken(encrypted);
  }

  return {
    ok: true,
    body: {
      token,
      registrationId: row.id,
      registrationNo: row.registration_no,
      manualCode: completed ? null : row.manual_code,
      eventId: row.event_id,
      checkCard: {
        index,
        total: cards.length,
        completed,
        name: current?.name ?? null,
        id: current?.id ?? null,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Event page helpers
// ---------------------------------------------------------------------------

const PUBLIC_STATUSES = new Set<string>(['published', 'registration_open', 'registration_closed', 'completed']);

/** Statuses shown on the public event pages (admins also read drafts and archived events through RLS). */
export function isPublicEventStatus<T extends { status: string }>(
  event: T
): event is T & { status: CatalogEventStatus } {
  return PUBLIC_STATUSES.has(event.status);
}

/** Only the events with a public status, typed for the public event components. */
export function onlyPublicEvents<T extends { status: string }>(events: T[]): Array<T & { status: CatalogEventStatus }> {
  return events.filter((event): event is T & { status: CatalogEventStatus } => isPublicEventStatus(event));
}

/** Same rule as `register_for_event`: open or published, and the deadline (if any) not passed. */
export function isRegistrationOpenFor(
  event: { status: string; registrationDeadlineIso?: string | null },
  now: Date = new Date()
): boolean {
  if (event.status !== 'registration_open' && event.status !== 'published') return false;
  const deadline = event.registrationDeadlineIso ? new Date(event.registrationDeadlineIso).getTime() : NaN;
  return Number.isNaN(deadline) || now.getTime() <= deadline;
}
