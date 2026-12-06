import type { Metadata } from 'next';
import { Suspense } from 'react';
import { APP_NAME } from '@/lib/brand';
import { PreferencesForm } from './preferences-form';

export const metadata: Metadata = {
  title: `E-posta tercihleri / Email preferences · ${APP_NAME}`,
  robots: { index: false, follow: false },
};

export default function EmailPreferencesPage() {
  return (
    <div className="min-h-[100dvh] bz-canvas px-4 py-10">
      <div className="mx-auto max-w-xl">
        <Suspense fallback={null}>
          <PreferencesForm />
        </Suspense>
      </div>
    </div>
  );
}
