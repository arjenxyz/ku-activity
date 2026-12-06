import type { AppRole } from '@/lib/auth/roles';

/**
 * Demo girişi gerçek Supabase hesaplarıyla çalışır (SEC-02). Hesaplar ayrı bir demo Supabase
 * projesinde durur; kimlik bilgileri yalnızca sunucu ortamındadır ve tarayıcıya hiç gitmez.
 *
 *   DEMO_MODE=true
 *   DEMO_ADMIN_EMAIL / DEMO_ADMIN_PASSWORD
 *   DEMO_STAFF_EMAIL / DEMO_STAFF_PASSWORD
 *   DEMO_STUDENT_EMAIL / DEMO_STUDENT_PASSWORD
 */
export function isDemoModeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.DEMO_MODE === 'true';
}

const ENV_PREFIX: Record<AppRole, string> = {
  admin: 'DEMO_ADMIN',
  staff: 'DEMO_STAFF',
  student: 'DEMO_STUDENT',
};

export function demoCredentials(
  role: AppRole,
  env: NodeJS.ProcessEnv = process.env,
): { email: string; password: string } | null {
  const prefix = ENV_PREFIX[role];
  const email = env[`${prefix}_EMAIL`]?.trim().toLowerCase();
  const password = env[`${prefix}_PASSWORD`];
  if (!email || !password) return null;
  return { email, password };
}

/** True only with DEMO_MODE=true and `email` equal to one of the configured demo account e-mails. */
export function isDemoEmail(email: string | null | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!isDemoModeEnabled(env) || !email) return false;
  const value = email.trim().toLowerCase();
  return (Object.values(ENV_PREFIX) as string[]).some((prefix) => {
    const configured = env[`${prefix}_EMAIL`]?.trim().toLowerCase();
    return Boolean(configured) && configured === value;
  });
}

/**
 * @deprecated Çerezli demo oturumu kaldırıldı; her zaman `null` döner. Yalnızca
 * `src/components/demo/DemoPanel.tsx` derlensin diye duruyor (CLEAN-01 siler).
 */
export const DEMO_COOKIE = 'bz_demo_removed';

/** @deprecated Bkz. DEMO_COOKIE. */
export async function verifyDemoCookie(value?: string | null): Promise<AppRole | null> {
  void value;
  return null;
}
