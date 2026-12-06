import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import {
  getCheckCardProgress,
  getRawToken,
  getRegistration,
} from '@/lib/demo/registrations-store';
import { isRegistrationFeeCleared } from '@/lib/payments/fee-gate';

type Params = { params: Promise<{ id: string }> };

/** Returns opaque check-in token for the student's own registration QR. */
export async function GET(request: Request, { params }: Params) {
  const auth = await requireRole(['student', 'admin']);
  if (!auth.ok) return auth.response;
  const session = auth.user;
  const { id } = await params;
  const row = getRegistration(id);
  const ownerKey = session.userId;
  if (!row || (row.ownerKey !== ownerKey && session.role !== 'admin')) {
    return NextResponse.json({ error: 'Kayıt bulunamadı' }, { status: 404 });
  }
  const eventId = new URL(request.url).searchParams.get('eventId')?.trim();
  if (eventId && row.eventId !== eventId) {
    return NextResponse.json({ error: 'Bu QR bu etkinliğe ait değil' }, { status: 400 });
  }
  if (row.status !== 'confirmed') {
    return NextResponse.json({ error: 'Bu kayıt için QR yok' }, { status: 400 });
  }
  if (!isRegistrationFeeCleared(row)) {
    return NextResponse.json(
      { error: 'Ücret onayı verilmeden geçiş kartı açılamaz' },
      { status: 403 }
    );
  }
  try {
    const progress = getCheckCardProgress(row);
    const token = progress.completed ? null : getRawToken(row);
    return NextResponse.json({
      token,
      registrationId: row.id,
      registrationNo: row.registrationNo,
      manualCode: progress.completed ? null : row.manualCode,
      eventId: row.eventId,
      checkCard: {
        index: progress.index,
        total: progress.total,
        completed: progress.completed,
        name: progress.current?.name ?? null,
        id: progress.current?.id ?? null,
      },
    });
  } catch {
    return NextResponse.json({ error: 'Token okunamadı' }, { status: 500 });
  }
}
