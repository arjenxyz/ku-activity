import 'server-only';
import { createAdminClient } from '@/utils/supabase/admin';
import type { UnsubscribeCategory } from './links';

export type NotificationPreferences = {
  reminders_enabled: boolean;
  reminder_2h_enabled: boolean;
  event_updates_enabled: boolean;
  quiet_hours_enabled: boolean;
  suppressed: boolean;
};

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  reminders_enabled: true,
  reminder_2h_enabled: true,
  event_updates_enabled: true,
  quiet_hours_enabled: true,
  suppressed: false,
};

export type PreferencesPatch = Partial<Omit<NotificationPreferences, 'suppressed'>>;

const KEYS = ['reminders_enabled', 'reminder_2h_enabled', 'event_updates_enabled', 'quiet_hours_enabled'] as const;

/** Yalnızca bilinen boolean alanları kabul eder; başka her şey yok sayılır. */
export function parsePreferencesPatch(body: unknown): PreferencesPatch | null {
  if (!body || typeof body !== 'object') return null;
  const patch: PreferencesPatch = {};
  for (const key of KEYS) {
    const value = (body as Record<string, unknown>)[key];
    if (value === undefined) continue;
    if (typeof value !== 'boolean') return null;
    patch[key] = value;
  }
  return Object.keys(patch).length ? patch : null;
}

export function patchForCategory(category: UnsubscribeCategory): PreferencesPatch {
  switch (category) {
    case 'reminders':
      return { reminders_enabled: false };
    case 'reminder_2h':
      return { reminder_2h_enabled: false };
    case 'event_updates':
      return { event_updates_enabled: false };
    case 'all':
      return { reminders_enabled: false, reminder_2h_enabled: false, event_updates_enabled: false };
  }
}

export async function readPreferences(profileId: string): Promise<{ preferences: NotificationPreferences; email: string | null } | null> {
  const db = createAdminClient();
  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('id, email')
    .eq('id', profileId)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  if (!profile) return null;
  const { data, error } = await db
    .from('notification_preferences')
    .select('reminders_enabled, reminder_2h_enabled, event_updates_enabled, quiet_hours_enabled, suppressed_at')
    .eq('profile_id', profileId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const preferences: NotificationPreferences = data
    ? {
        reminders_enabled: data.reminders_enabled,
        reminder_2h_enabled: data.reminder_2h_enabled,
        event_updates_enabled: data.event_updates_enabled,
        quiet_hours_enabled: data.quiet_hours_enabled,
        suppressed: Boolean(data.suppressed_at),
      }
    : DEFAULT_PREFERENCES;
  return { preferences, email: (profile.email as string | null) ?? null };
}

export async function updatePreferences(profileId: string, patch: PreferencesPatch) {
  const db = createAdminClient();
  const { error } = await db
    .from('notification_preferences')
    .upsert({ profile_id: profileId, ...patch }, { onConflict: 'profile_id' });
  if (error) throw new Error(error.message);
  return readPreferences(profileId);
}

/** "ayse.yilmaz@gmail.com" → "ay•••@gmail.com" (sayfada kimin tercihleri olduğu anlaşılsın, adres sızmasın) */
export function maskEmail(email: string | null): string | null {
  if (!email || !email.includes('@')) return null;
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}•••@${domain}`;
}
