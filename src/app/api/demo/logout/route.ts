import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';

export const dynamic = 'force-dynamic';

/** Supabase oturumunu kapatır (demo hesapları gerçek Supabase kullanıcılarıdır). */
export async function POST() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Supabase yapılandırılmamışsa kapatılacak oturum da yoktur.
  }
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
