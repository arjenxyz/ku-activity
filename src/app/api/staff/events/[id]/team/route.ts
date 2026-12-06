import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { dataErrorResponse } from '@/lib/data/errors';
import { getDb, isUuid } from '@/lib/data/db';

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  const auth = await requireRole(['staff']);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => null)) as { profileId?: unknown } | null;
  const profileId = typeof body?.profileId === 'string' ? body.profileId : '';
  if (!isUuid(profileId)) return NextResponse.json({ error: 'Geçersiz görevli' }, { status: 400 });

  try {
    const { id } = await params;
    const { error } = await (await getDb()).rpc('assign_event_staff', {
      p_event_id: id,
      p_profile_id: profileId,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return dataErrorResponse(error, 'Görevli atanamadı');
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const auth = await requireRole(['staff']);
  if (!auth.ok) return auth.response;
  const profileId = new URL(request.url).searchParams.get('profileId') ?? '';
  if (!isUuid(profileId)) return NextResponse.json({ error: 'Geçersiz görevli' }, { status: 400 });

  try {
    const { id } = await params;
    const { error } = await (await getDb()).rpc('remove_event_staff', {
      p_event_id: id,
      p_profile_id: profileId,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return dataErrorResponse(error, 'Görevli kaldırılamadı');
  }
}
