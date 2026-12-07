'use client';

/**
 * Cloudflare Turnstile bot doğrulaması (BOT-01). Ücretsiz; çoğu kişi hiçbir şey görmez
 * ("managed" pencere + `interaction-only` görünüm), yalnızca şüpheli durumda kutu açılır.
 *
 * `NEXT_PUBLIC_TURNSTILE_SITE_KEY` boşsa (yerel, CI, anahtarsız deploy) hiçbir şey çizmez ve
 * `useTurnstile().token` hep `undefined` kalır: akışlar eskisi gibi çalışır.
 *
 * Jetonlar tek kullanımlık ve 5 dakika geçerlidir. Her gönderimden sonra `reset()` çağırın;
 * pencere yeniden kurulur ve yeni jeton üretir.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export const TURNSTILE_SITE_KEY = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '').trim();
export const TURNSTILE_ENABLED = TURNSTILE_SITE_KEY.length > 0;

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type RenderOptions = {
  sitekey: string;
  action?: string;
  language?: string;
  appearance?: 'always' | 'execute' | 'interaction-only';
  'refresh-expired'?: 'auto' | 'manual' | 'never';
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => boolean | void;
  'timeout-callback'?: () => void;
};

type TurnstileApi = {
  render: (element: HTMLElement, options: RenderOptions) => string | undefined;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

/** Betiği yalnızca ilk pencere çizilirken, bir kez yükler. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('turnstile script failed'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

type TurnstileProps = {
  onToken: (token: string | null) => void;
  /** Betik yüklenemedi (ör. reklam engelleyici, ağ). */
  onLoadError?: () => void;
  /** Cloudflare panelindeki istatistikler için etiket, ör. `login`, `signup`. */
  action?: string;
  language?: 'tr' | 'en';
  className?: string;
};

export function Turnstile({ onToken, onLoadError, action, language = 'tr', className }: TurnstileProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const callback = useRef(onToken);
  const loadError = useRef(onLoadError);
  useEffect(() => {
    callback.current = onToken;
    loadError.current = onLoadError;
  }, [onToken, onLoadError]);

  useEffect(() => {
    if (!TURNSTILE_ENABLED || !container.current) return;
    let widgetId: string | undefined;
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled || !container.current) return;
        widgetId = api.render(container.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          language,
          appearance: 'interaction-only',
          'refresh-expired': 'auto',
          callback: (token) => callback.current(token),
          'expired-callback': () => callback.current(null),
          'timeout-callback': () => callback.current(null),
          'error-callback': () => {
            callback.current(null);
            // Cloudflare kendisi yeniden dener.
          },
        });
      })
      .catch(() => {
        callback.current(null);
        loadError.current?.();
      });
    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          // pencere zaten kaldırılmış
        }
      }
    };
  }, [action, language]);

  if (!TURNSTILE_ENABLED) return null;
  return <div ref={container} className={className} data-testid="turnstile" />;
}

export const CAPTCHA_TEXT = {
  tr: {
    wait: 'Güvenlik doğrulaması sürüyor. Birkaç saniye bekleyip tekrar dene.',
    failed: 'Güvenlik doğrulaması yüklenemedi. Reklam engelleyiciyi bu sitede kapatıp sayfayı yenile.',
  },
  en: {
    wait: 'The security check is still running. Wait a few seconds and try again.',
    failed: "The security check couldn't load. Turn off your ad blocker for this site and reload the page.",
  },
} as const;

/** Gönderim engelleniyorsa gösterilecek metin, yoksa null. */
export function captchaBlocker(c: { ready: boolean; failed: boolean }, lang: 'tr' | 'en'): string | null {
  if (c.ready) return null;
  return c.failed ? CAPTCHA_TEXT[lang].failed : CAPTCHA_TEXT[lang].wait;
}

/**
 * Bir form için Turnstile durumu. `widget` forma konur; `token` gönderimde kullanılır;
 * `ready` false iken gönderim beklemelidir; `reset()` her denemeden sonra çağrılır.
 */
export function useTurnstile(action: string, language: 'tr' | 'en' = 'tr') {
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const reset = useCallback(() => {
    setToken(null);
    setFailed(false);
    setRound((value) => value + 1);
  }, []);
  const onToken = useCallback((value: string | null) => {
    setToken(value);
    if (value) setFailed(false);
  }, []);
  const onLoadError = useCallback(() => setFailed(true), []);
  const widget = TURNSTILE_ENABLED ? (
    <Turnstile
      key={`${action}-${round}`}
      action={action}
      language={language}
      onToken={onToken}
      onLoadError={onLoadError}
      className="flex justify-center"
    />
  ) : null;
  return {
    enabled: TURNSTILE_ENABLED,
    /** Cloudflare betiği yüklenemedi: kullanıcıya engelleyiciyi kapatmasını söyleyin. */
    failed,
    token: TURNSTILE_ENABLED ? token ?? undefined : undefined,
    ready: !TURNSTILE_ENABLED || token !== null,
    reset,
    widget,
  };
}
