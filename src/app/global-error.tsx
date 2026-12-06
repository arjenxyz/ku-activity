'use client';

import { useEffect } from 'react';
import './globals.css';

/**
 * Last-resort error page (the root layout itself failed). Reports to Sentry when it is configured.
 * Renders its own <html> because the root layout is not available here.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
      void import('@sentry/nextjs').then((Sentry) => Sentry.captureException(error));
    }
  }, [error]);

  return (
    <html lang="tr">
      <body className="bz-canvas flex min-h-screen items-center justify-center p-6 font-sans">
        <main className="bz-card max-w-md p-8 text-center">
          <h1 className="bz-heading text-2xl">Bir şeyler ters gitti</h1>
          <p className="mt-3 text-ink-soft">
            Beklenmeyen bir hata oluştu. Lütfen sayfayı yeniden dene.
          </p>
          <p className="mt-1 text-sm text-ink-muted">Something went wrong. Please try again.</p>
          <button type="button" onClick={reset} className="bz-btn mt-6">
            Yeniden dene
          </button>
        </main>
      </body>
    </html>
  );
}
