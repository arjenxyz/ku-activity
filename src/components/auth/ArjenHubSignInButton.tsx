'use client';

const SSO_BASE = (process.env.NEXT_PUBLIC_ARJENHUB_SSO_URL ?? '').trim().replace(/\/+$/, '');
const CLIENT_ID = (process.env.NEXT_PUBLIC_ARJENHUB_CLIENT_ID ?? '').trim();

/** Düğme yalnızca ArjenHub istemcisi yapılandırıldığında görünür (build sırasında okunur). */
export const ARJENHUB_UI_ENABLED = Boolean(SSO_BASE && CLIENT_ID);

type Props = { disabled?: boolean; next?: string };

/**
 * "ArjenHub ile giriş yap" düğmesi. Tam sayfa yönlendirme yapar (/api/auth/arjenhub/start):
 * PKCE doğrulayıcısı sunucuda httpOnly çerezde kalır, tarayıcıya hiç verilmez.
 */
export function ArjenHubSignInButton({ disabled, next }: Props) {
  if (!ARJENHUB_UI_ENABLED) return null;
  const href = `/api/auth/arjenhub/start${next ? `?next=${encodeURIComponent(next)}` : ''}`;

  return (
    <a
      href={disabled ? undefined : href}
      aria-disabled={disabled || undefined}
      className={`group relative flex min-h-touch w-full items-center justify-center gap-3 rounded-full border border-slate-200 bg-white px-5 font-semibold text-ink shadow-sm transition hover:border-slate-300 hover:shadow-md focus:outline-none focus-visible:ring-4 focus-visible:ring-grape-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white ${
        disabled ? 'pointer-events-none opacity-60' : ''
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- harici, ArjenHub'ın barındırdığı logo */}
      <img
        src={`${SSO_BASE}/arjenhub-mark.png`}
        alt=""
        aria-hidden="true"
        width={22}
        height={22}
        className="h-[22px] w-[22px] shrink-0 rounded-md object-cover"
      />
      <span>ArjenHub ile giriş yap</span>
    </a>
  );
}

export function AuthDivider({ label = 'veya' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-ink-muted" role="separator">
      <span className="h-px flex-1 bg-grape-100 dark:bg-slate-700" />
      {label}
      <span className="h-px flex-1 bg-grape-100 dark:bg-slate-700" />
    </div>
  );
}
