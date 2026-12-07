/**
 * IP veya kullanıcı başına hız sınırı (BOT-01). Sayaç Postgres'teki `rate_limit_hit` fonksiyonundadır
 * (AUTO-01, migration 014): çağrı sayacı artırır, pencerede sınır AŞILDIYSA true döner (engelle).
 *
 * Ham IP asla saklanmaz: anahtar, sunucu tuzuyla HMAC-SHA256 özetidir. Tuz `IP_HASH_SALT`; boşsa
 * service role anahtarından türetilir (ayrı ayar gerektirmez). İkisi de yoksa sınır atlanır.
 *
 * Fail-open: fonksiyon yoksa (014 henüz uygulanmadı), service role yoksa ya da veritabanı hata
 * verirse istek geçer. Bot koruması kayıt akışını asla kilitlememeli.
 */
import { createHmac } from 'node:crypto';
import { createAdminClient } from '@/utils/supabase/admin';
import { logServerError } from '@/lib/safe-api-error';

export type RateRule = { name: string; windowSeconds: number; max: number };

export const RATE_RULES = {
  signup: { name: 'signup', windowSeconds: 3600, max: 5 },
  teamApplication: { name: 'team_application', windowSeconds: 3600, max: 3 },
  forum: { name: 'forum', windowSeconds: 3600, max: 5 },
  eventRegistration: { name: 'event_registration', windowSeconds: 3600, max: 20 },
} satisfies Record<string, RateRule>;

/** İstemci IP'si: Vercel `x-forwarded-for` başlığının ilk değerini doğru doldurur. */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get('x-vercel-forwarded-for') ?? headers.get('x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  if (first) return first;
  const real = headers.get('x-real-ip')?.trim();
  return real || null;
}

function hashSalt(env: NodeJS.ProcessEnv): string | null {
  const salt = (env.IP_HASH_SALT ?? '').trim();
  if (salt) return salt;
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  return serviceKey ? `ip-hash:${serviceKey}` : null;
}

/** IP'nin tuzlu özeti (hex, 32 karakter). Tuz yoksa null. */
export function hashIp(ip: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const salt = hashSalt(env);
  if (!salt || !ip) return null;
  return createHmac('sha256', salt).update(ip.trim().toLowerCase()).digest('hex').slice(0, 32);
}

/** IP'ye göre anahtar, ör. `signup:ip:ab12…`. IP veya tuz yoksa null. */
export function ipRateKey(rule: RateRule, headers: Headers, env: NodeJS.ProcessEnv = process.env): string | null {
  const ip = clientIp(headers);
  const hashed = ip ? hashIp(ip, env) : null;
  return hashed ? `${rule.name}:ip:${hashed}` : null;
}

/** true: sınır aşıldı, isteği 429 ile reddet. Anahtar yoksa ya da sayaç çalışmıyorsa false. */
export async function rateLimited(key: string | null, rule: RateRule): Promise<boolean> {
  if (!key) return false;
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return false;
  }
  try {
    const { data, error } = await admin.rpc('rate_limit_hit', {
      p_key: key,
      p_window_seconds: rule.windowSeconds,
      p_max: rule.max,
    });
    if (error) {
      // 42883 / PGRST202: fonksiyon henüz yok (014 uygulanmadı). Sessizce geç.
      if (error.code !== '42883' && error.code !== 'PGRST202') logServerError('rate_limit', { code: error.code, rule: rule.name });
      return false;
    }
    return data === true;
  } catch (err) {
    logServerError('rate_limit', err instanceof Error ? err.message : 'rpc');
    return false;
  }
}
