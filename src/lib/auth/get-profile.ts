import { createClient } from '@/utils/supabase/server';
import { isAppRole, type AppRole } from '@/lib/auth/roles';

export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  student_no: string | null;
  department: string | null;
  class_year: string | null;
  phone?: string | null;
  role: AppRole;
  is_active: boolean;
};

/** Supabase Auth'un doğruladığı oturum kullanıcısından gerekli alanlar. */
export type AuthIdentity = {
  id: string;
  email: string | null;
  email_confirmed_at: string | null;
};

export type SessionIdentity = {
  profile: Profile;
  authUser: AuthIdentity;
};

/** Aktif profili ve onu taşıyan Auth kullanıcısını birlikte döndürür. */
export async function getSessionIdentity(): Promise<SessionIdentity | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, student_no, department, class_year, phone, role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (error || !data || !isAppRole(data.role)) return null;
  if (!data.is_active) return null;

  return {
    profile: data as Profile,
    authUser: {
      id: user.id,
      email: user.email ?? null,
      email_confirmed_at: user.email_confirmed_at ?? null,
    },
  };
}

export async function getSessionProfile(): Promise<Profile | null> {
  return (await getSessionIdentity())?.profile ?? null;
}
