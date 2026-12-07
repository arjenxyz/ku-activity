import Image from 'next/image';
import { arjenHubPublicConfig } from '@/lib/auth/arjenhub-shared';

/**
 * "ArjenHub ile giriş yap" düğmesi + "veya" ayırıcı.
 * NEXT_PUBLIC_ARJENHUB_SSO_URL ve NEXT_PUBLIC_ARJENHUB_CLIENT_ID boşsa hiçbir şey çizmez.
 * Düz bağlantıdır: akışı sunucu (/api/auth/arjenhub/start) başlatır, JS gerekmez.
 */
export function ArjenHubButton({ next }: { next?: string }) {
  if (!arjenHubPublicConfig()) return null;
  const href = next && next !== '/' ? `/api/auth/arjenhub/start?next=${encodeURIComponent(next)}` : '/api/auth/arjenhub/start';
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-ink-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-grape-100" />
        veya
        <span className="h-px flex-1 bg-grape-100" />
      </div>
      <a
        href={href}
        className="group flex min-h-touch w-full items-center justify-center gap-3 rounded-full border border-grape-100 bg-white px-5 py-2.5 text-sm font-semibold text-ink shadow-soft transition hover:-translate-y-px hover:border-grape-200 focus:outline-none focus:ring-4 focus:ring-grape-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
      >
        <Image src="/brand/arjenhub-mark.png" alt="" aria-hidden="true" width={22} height={22} className="h-[22px] w-[22px] rounded-md" />
        ArjenHub ile giriş yap
      </a>
      <p className="text-center text-xs text-ink-muted">
        Kimlik kodun ve telefonundaki onayla, şifre girmeden giriş yaparsın.
      </p>
    </div>
  );
}
