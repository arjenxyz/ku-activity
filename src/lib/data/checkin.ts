import { NextResponse } from 'next/server';
import type { SiteSession } from '@/lib/auth/get-site-session';
import { hashCheckinToken, isManualCheckinCode, normalizeManualCode } from '@/lib/checkin-token';
import { attendanceMessages, checkinResultMessage } from '@/lib/i18n/attendance-messages';
import { isCheckinQrToken } from '@/lib/qr/qr-service';
import type { Db } from '@/lib/data/db';
import { dataErrorResponse, toDataErrorCode, type DataErrorBody } from '@/lib/data/errors';
import { listVisibleEvents, type DataCatalogEvent, type EventWithCounts } from '@/lib/data/events-read';

/** Parsed `record_checkin` RPC result (migration 007). */
export type CheckinRpcResult = {
  duplicate: boolean;
  completed: boolean;
  registrationId: string;
  registrationNo: string;
  ownerName: string;
  eventTitle: string;
  dayId: string | null;
  checkedInAt: string;
  checkCardId: string | null;
  checkCardName: string | null;
  nextCheckCardName: string | null;
};

/** JSON body of a successful `POST /api/check-in` (unchanged from the demo store version). */
export type CheckinResponse = {
  ok: true;
  duplicate: boolean;
  completed: boolean;
  registrationNo: string;
  name: string;
  eventTitle: string;
  dayLabel: string | null;
  checkedInAt: string;
  checkCardName: string | null;
  nextCheckCardName: string | null;
  message: string;
};

/** What the scanner sent: a QR token or a typed manual code. Never log it. */
export type CheckinInput = { tokenHash: string; manualCode: null } | { tokenHash: null; manualCode: string };

/** Classify the scanned / typed value. Returns null when it is neither a token nor a manual code. */
export function parseCheckinInput(raw: string): CheckinInput | null {
  const value = raw.trim();
  if (!value) return null;
  if (isManualCheckinCode(value)) return { tokenHash: null, manualCode: normalizeManualCode(value) };
  if (isCheckinQrToken(value)) return { tokenHash: hashCheckinToken(value), manualCode: null };
  return null;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function strOrNull(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

export function parseCheckinRpc(data: unknown): CheckinRpcResult {
  const o = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return {
    duplicate: o.duplicate === true,
    completed: o.completed === true,
    registrationId: str(o.registration_id),
    registrationNo: str(o.registration_no),
    ownerName: str(o.owner_name),
    eventTitle: str(o.event_title),
    dayId: strOrNull(o.day_id),
    checkedInAt: str(o.checked_in_at),
    checkCardId: strOrNull(o.check_card_id),
    checkCardName: strOrNull(o.check_card_name),
    nextCheckCardName: strOrNull(o.next_check_card_name),
  };
}

/** Map the RPC result to the API JSON the scanner screens read. */
export function toCheckinResponse(
  result: CheckinRpcResult,
  event: Pick<DataCatalogEvent, 'title' | 'days'>
): CheckinResponse {
  const day = result.dayId ? event.days.find((item) => item.id === result.dayId) : undefined;
  return {
    ok: true,
    duplicate: result.duplicate,
    completed: result.completed,
    registrationNo: result.registrationNo,
    name: result.ownerName,
    eventTitle: result.eventTitle || event.title,
    dayLabel: day?.label ?? null,
    checkedInAt: result.checkedInAt,
    checkCardName: result.checkCardName,
    nextCheckCardName: result.nextCheckCardName,
    message: checkinResultMessage(result),
  };
}

/** One atomic `record_checkin` call. Throws the PostgrestError (map it with `checkinErrorResponse`). */
export async function recordCheckin(
  db: Db,
  args: { eventId: string; input: CheckinInput; dayId: string | null }
): Promise<CheckinRpcResult> {
  const { data, error } = await db.rpc('record_checkin', {
    p_event_id: args.eventId,
    // The RPC takes exactly one of hash / code; the generated types mark both as non-null.
    p_token_hash: args.input.tokenHash as string,
    p_manual_code: args.input.manualCode as string,
    p_day_id: args.dayId as string,
  });
  if (error) throw error;
  return parseCheckinRpc(data);
}

/** Error response with check-in wording for the codes a scanner sees most. */
export function checkinErrorResponse(error: unknown): NextResponse<DataErrorBody> {
  const code = toDataErrorCode(error);
  if (code === 'FORBIDDEN') {
    return NextResponse.json({ error: attendanceMessages.notAssigned, code }, { status: 403 });
  }
  if (code === 'NOT_FOUND') {
    return NextResponse.json({ error: attendanceMessages.passNotFound, code }, { status: 404 });
  }
  return dataErrorResponse(error, attendanceMessages.failed);
}

/** Event ids and slugs the staff member is assigned to (RLS returns only their own rows). */
export async function listAssignedEventKeys(db: Db, profileId: string): Promise<Set<string>> {
  const { data, error } = await db
    .from('event_staff_assignments')
    .select('event_id, events(slug)')
    .eq('profile_id', profileId);
  if (error) throw error;
  const keys = new Set<string>();
  for (const row of (data ?? []) as unknown as Array<{ event_id: string; events: { slug: string } | null }>) {
    keys.add(row.event_id);
    if (row.events?.slug) keys.add(row.events.slug);
  }
  return keys;
}

/** Statuses that never appear on a scanner. */
const HIDDEN_STATUSES = new Set(['draft', 'archived']);

/**
 * Events the caller may scan. Admin: every event except drafts and archived ones.
 * Staff: events assigned to them through `event_staff_assignments` (same rule as the RPC).
 */
export async function listCheckinEvents(
  db: Db,
  user: Pick<SiteSession, 'userId' | 'role'>
): Promise<EventWithCounts[]> {
  const events = (await listVisibleEvents(db)).filter((event) => !HIDDEN_STATUSES.has(event.status));
  if (user.role === 'admin') return events;
  if (user.role !== 'staff') return [];
  const assigned = await listAssignedEventKeys(db, user.userId);
  return events.filter((event) => assigned.has(event.id));
}
