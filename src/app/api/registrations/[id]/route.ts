import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import {
  cancelRegistration,
  getRegistration,
} from '@/lib/demo/registrations-store';
import { presentRegistration } from '@/lib/registrations/present';

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const auth = await requireRole(['student', 'admin']);
  if (!auth.ok) return auth.response;
  const session = auth.user;
  const { id } = await params;
  const row = getRegistration(id);
  const ownerKey = session.userId;
  if (!row || (row.ownerKey !== ownerKey && session.role !== 'admin')) {
    return NextResponse.json({ error: 'Kayıt bulunamadı' }, { status: 404 });
  }
  return NextResponse.json({ registration: presentRegistration(row) });
}

export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireRole(['student']);
  if (!auth.ok) return auth.response;
  const session = auth.user;
  const { id } = await params;
  try {
    const row = cancelRegistration(id, session.userId);
    return NextResponse.json({ registration: presentRegistration(row) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'İptal başarısız' },
      { status: 400 }
    );
  }
}
