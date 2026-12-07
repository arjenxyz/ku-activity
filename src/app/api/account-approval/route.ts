import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';
import { normalizeApprovalQrCode } from '@/lib/qr/qr-service';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_TTL_MS = 15 * 60 * 1000;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function createCode() {
  const bytes = randomBytes(16);
  let suffix = '';
  for (const byte of bytes) suffix += CODE_ALPHABET[byte & 31];
  return `KU-${suffix}`;
}

async function authenticatedUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { supabase, user: null };
  return { supabase, user };
}

export async function GET() {
  try {
    const { supabase, user } = await authenticatedUser();
    if (!user) return json({ error: 'Oturum açman gerekiyor.' }, 401);

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('approval_status, is_active')
      .eq('id', user.id)
      .maybeSingle();
    if (error || !profile) return json({ error: 'Profil bilgisi okunamadı.' }, 404);

    if (!user.email_confirmed_at) return json({ state: 'email_unconfirmed' });
    if (profile.approval_status === 'pending' && !profile.is_active) {
      return json({ state: 'pending' });
    }
    if (profile.approval_status === 'approved' && profile.is_active) {
      return json({ state: 'approved' });
    }
    return json({ state: 'inactive' });
  } catch {
    return json({ error: 'Hesap durumu şu an okunamıyor.' }, 500);
  }
}

export async function POST() {
  try {
    const { supabase, user } = await authenticatedUser();
    if (!user) return json({ error: 'Oturum açman gerekiyor.' }, 401);
    if (!user.email_confirmed_at) return json({ error: 'Önce e-posta adresini doğrula.' }, 403);

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('approval_status, is_active')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError || !profile) return json({ error: 'Profil bilgisi okunamadı.' }, 404);
    if (profile.approval_status !== 'pending' || profile.is_active) {
      return json({ error: 'Bu hesap için yönetici onayı beklenmiyor.' }, 409);
    }

    const code = createCode();
    const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
    const codeHash = createHash('sha256').update(code, 'utf8').digest('hex');
    const admin = createAdminClient();
    const { data: updated, error: updateError } = await admin
      .from('account_approval_tokens')
      .upsert({ profile_id: user.id, token_hash: codeHash, expires_at: expiresAt }, { onConflict: 'profile_id' })
      .select('profile_id')
      .maybeSingle();
    if (updateError || !updated) return json({ error: 'Onay kodu oluşturulamadı.' }, 500);

    return json({ code: normalizeApprovalQrCode(code), expiresAt });
  } catch {
    return json({ error: 'Onay kodu oluşturulamadı.' }, 500);
  }
}
