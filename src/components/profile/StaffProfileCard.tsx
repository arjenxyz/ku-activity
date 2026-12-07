'use client';

import { useLocale } from '@/lib/i18n/LocaleProvider';

type ProfileStrings = {
  eyebrow: string;
  title: string;
  description: string;
  name: string;
  email: string;
  role: string;
  staff: string;
};

const ENGLISH: ProfileStrings = {
  eyebrow: 'My account',
  title: 'Profile',
  description: 'Your staff account details are shown here.',
  name: 'Name',
  email: 'E-mail',
  role: 'Role',
  staff: 'Staff',
};

const TURKISH: ProfileStrings = {
  eyebrow: 'Hesabım',
  title: 'Profil',
  description: 'Görevli hesabının bilgileri burada görüntülenir.',
  name: 'Ad soyad',
  email: 'E-posta',
  role: 'Rol',
  staff: 'Görevli',
};

export function StaffProfileCard({ name, email }: { name: string; email: string | null }) {
  const { locale } = useLocale();
  const t = locale === 'tr' ? TURKISH : ENGLISH;

  return (
    <>
      <header className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-grape-700">
          {t.eyebrow}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">{t.title}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">
          {t.description}
        </p>
      </header>
      <section
        aria-label={t.title}
        className="mt-8 rounded-[1.75rem] border border-grape-100/70 bg-white/90 p-5 shadow-sm shadow-slate-900/5"
      >
        <dl className="space-y-4">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.name}</dt>
            <dd className="mt-1 break-words text-sm font-medium text-ink">{name || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.email}</dt>
            <dd className="mt-1 break-all text-sm font-medium text-ink">{email || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.role}</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{t.staff}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
