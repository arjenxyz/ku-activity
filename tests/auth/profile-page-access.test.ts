import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { LocaleProvider } from '@/lib/i18n/LocaleProvider';
import ProfilePage from '@/app/profil/page';
import { mockSession, makeSession, SESSIONS } from '../helpers/session';
import { devUser, profileFor, signInSupabaseUser } from '../helpers/supabase-user';

vi.mock('next/navigation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/navigation')>();
  return {
    ...actual,
    useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
    usePathname: () => '/profil',
  };
});

vi.mock('@/utils/supabase/middleware', async () => {
  const { NextResponse } = await import('next/server');
  const { createClient } = await import('@/utils/supabase/server');
  return {
    updateSession: vi.fn(async () => NextResponse.next()),
    getSupabaseMiddlewareClient: vi.fn(async () => createClient()),
  };
});

vi.mock('@/components/home/HomeHeader', () => ({
  HomeHeader: () => null,
}));

vi.mock('@/components/profile/StudentProfileForm', async () => {
  const { createElement } = await import('react');
  return {
    StudentProfileForm: () => createElement('div', null, 'Student profile form'),
  };
});

vi.mock('@/components/profile/MfaSettings', async () => {
  const { createElement } = await import('react');
  return {
    MfaSettings: () => createElement('div', null, 'MFA settings'),
  };
});

afterEach(() => {
  signInSupabaseUser(null, null);
});

async function runMiddleware(path: string) {
  const { middleware } = await import('@/middleware');
  const response = await middleware(new NextRequest(`http://localhost:3000${path}`));
  return response.headers.get('location');
}

async function renderProfile(role: 'student' | 'staff' | 'admin', locale: 'tr' | 'en' = 'en') {
  mockSession(
    role === 'staff'
      ? { ...makeSession('staff', 'staff-test-id', 'Test Staff'), email: 'staff@example.test' }
      : SESSIONS[role],
  );
  const page = await ProfilePage();
  return renderToStaticMarkup(
    createElement(LocaleProvider, { initialLocale: locale, children: page }),
  );
}

describe('/profil access', () => {
  it('lets staff into /profil while keeping /kayitlarim and /qr student-only', async () => {
    signInSupabaseUser(devUser(), profileFor('staff'));
    expect(await runMiddleware('/profil')).toBeNull();
    expect(await runMiddleware('/kayitlarim')).toBe('http://localhost:3000/staff');
    expect(await runMiddleware('/qr')).toBe('http://localhost:3000/staff');
  });

  it('keeps student and admin access and sends anonymous requests to login', async () => {
    signInSupabaseUser(devUser(), profileFor('student'));
    expect(await runMiddleware('/profil')).toBeNull();
    signInSupabaseUser(devUser(), profileFor('admin'));
    expect(await runMiddleware('/profil')).toBeNull();
    signInSupabaseUser(null, null);
    expect(await runMiddleware('/profil')).toBe('http://localhost:3000/login');
  });

  it('shows staff read-only details and MFA without the student form', async () => {
    const html = await renderProfile('staff');
    expect(html).toContain('Test Staff');
    expect(html).toContain('staff@example.test');
    expect(html).toContain('Staff');
    expect(html).toContain('Name');
    expect(html).toContain('MFA settings');
    expect(html).not.toContain('Student profile form');
  });

  it('localizes the staff profile card in Turkish', async () => {
    const html = await renderProfile('staff', 'tr');
    expect(html).toContain('Görevli');
    expect(html).toContain('Ad soyad');
    expect(html).not.toContain('Name');
  });

  it.each(['student', 'admin'] as const)('keeps the existing %s profile content', async (role) => {
    const html = await renderProfile(role);
    expect(html).toContain('Student profile form');
    expect(html).toContain('MFA settings');
  });
});
