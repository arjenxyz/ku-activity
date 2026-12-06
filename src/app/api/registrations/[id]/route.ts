import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { getDb } from '@/lib/data/db';
import { demoForbidden, isLegacyDemo } from '@/lib/data/errors';
import {
  cancelRegistration,
  canReadRegistration,
  getRegistrationRecord,
  registrationErrorResponse,
} from '@/lib/data/registrations';
import { presentRegistration } from '@/lib/registrations/present';

type Params = { params: Promise<{ id: string }> };

const NOT_FOUND = { error: 'Kayıt bulunamadı' };

export async function GET(_request: Request, { params }: Params) {
  const auth = await requireRole(['student', 'admin']);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (isLegacyDemo(auth.user)) return NextResponse.json(NOT_FOUND, { status: 404 });
  try {
    const db = await getDb();
    const record = await getRegistrationRecord(db, id);
    if (!record || !canReadRegistration(record, auth.user)) {
      return NextResponse.json(NOT_FOUND, { status: 404 });
    }
    return NextResponse.json(
      { registration: presentRegistration(record) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return registrationErrorResponse(error, 'Kayıt yüklenemedi');
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireRole(['student']);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (isLegacyDemo(auth.user)) return demoForbidden();
  try {
    const db = await getDb();
    const record = await getRegistrationRecord(db, id);
    if (!record || record.profile_id !== auth.user.userId) {
      return NextResponse.json(NOT_FOUND, { status: 404 });
    }
    await cancelRegistration(db, record.id);
    const updated = await getRegistrationRecord(db, record.id);
    return NextResponse.json({
      registration: presentRegistration(updated ?? { ...record, status: 'cancelled' }),
    });
  } catch (error) {
    return registrationErrorResponse(error, 'İptal başarısız');
  }
}
