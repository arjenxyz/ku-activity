import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as React from 'react';
import { render } from 'react-email';
import { describe, expect, it } from 'vitest';
import AuthEmail, { AUTH_COPY, type AuthEmailKind } from '@/emails/auth-email';
import type { EmailLocale } from '@/lib/email/format';
import {
  buildEmail,
  KIND_LABELS,
  NOTIFICATION_KINDS,
  OPTIONAL_KIND_CATEGORY,
  SAMPLE_NAME,
  SAMPLE_NOW,
  samplePayload,
} from '@/lib/email/registry';

const BASE = 'https://bulusuruz.example';
/** `EMAIL_PREVIEW_DIR=.email-preview npm run email:export` writes every template as HTML. */
const OUT = process.env.EMAIL_PREVIEW_DIR;

async function renderKind(kind: (typeof NOTIFICATION_KINDS)[number], payload = samplePayload(kind), locale: EmailLocale = 'tr') {
  const built = buildEmail(kind, payload, {
    locale,
    baseUrl: BASE,
    fullName: SAMPLE_NAME,
    preferencesUrl: `${BASE}/eposta-tercihleri?t=x`,
    unsubscribeUrl: `${BASE}/api/notifications/unsubscribe?t=x&c=reminders`,
    now: SAMPLE_NOW,
  });
  const html = await render(built.element);
  const text = await render(built.element, { plainText: true });
  return { ...built, html, text };
}

describe('notification templates', () => {
  const CASES = NOTIFICATION_KINDS.flatMap((kind) => (['tr', 'en'] as const).map((locale) => [kind, locale] as const));
  it.each(CASES)('%s (%s) renders clean HTML and text', async (kind, locale) => {
    const { subject, html, text } = await renderKind(kind, samplePayload(kind), locale);
    expect(subject.length).toBeGreaterThan(8);
    expect(subject.length).toBeLessThanOrEqual(90);
    for (const bad of ['undefined', 'NaN', 'Invalid Date', '[object Object]', 'null']) {
      expect(html).not.toContain(bad);
      expect(text).not.toContain(bad);
    }
    expect(html).toContain(`lang="${locale}"`);
    if (locale === 'tr') {
      expect(text).toContain('Merhaba Ayşe');
    } else {
      expect(text).toContain('Hi Ayşe');
      expect(text).toContain('The Buluşuruz team');
      // no Turkish UI copy leaks into the English e-mail (the sample event data itself is Turkish)
      for (const word of ['Merhaba', 'Görüşmek', 'Kayıt no', 'Etkinlik', 'Nerede', 'tercihlerim', 'Açıklama', 'yarın', 'bağımsız']) {
        expect(text).not.toContain(word);
        expect(subject).not.toContain(word);
      }
    }
    expect(html).toContain('Buluşuruz');
    // never the university or old brand
    expect(html.toLowerCase()).not.toContain('kastamonu');
    expect(html.toLowerCase()).not.toContain(['crew', 'ledger'].join(''));
    // Gmail clips messages over ~102 KB
    expect(Buffer.byteLength(html, 'utf8')).toBeLessThan(100_000);

    const optional = Boolean(OPTIONAL_KIND_CATEGORY[kind]);
    expect(html.includes('/api/notifications/unsubscribe')).toBe(optional);

    if (OUT) {
      mkdirSync(OUT, { recursive: true });
      const suffix = locale === 'tr' ? '' : '.en';
      writeFileSync(path.join(OUT, `${kind}${suffix}.html`), html);
      writeFileSync(path.join(OUT, `${kind}${suffix}.txt`), `${locale === 'tr' ? 'Konu' : 'Subject'}: ${subject}\n\n${text}`);
    }
  });

  it('payment_due shows the amount, grouped IBAN and the payment code', async () => {
    const { html, text, subject } = await renderKind('payment_due');
    expect(subject).toContain('Kapadokya');
    expect(text).toContain('KPD-7F3A');
    expect(text).toContain('TR12 0006 4000 0011 2345 6789 01');
    expect(html).toMatch(/1\.250/);
  });

  it('payment_due without an IBAN explains cash payment instead of a transfer', async () => {
    const payload = samplePayload('payment_due');
    const { text } = await renderKind('payment_due', { ...payload, payment: { amount_due: 100, payment_code: 'X-1', iban: null } });
    expect(text).toContain('elden');
    expect(text).not.toContain('Dekontumu yükle');
  });

  it('a 24h reminder with an unpaid fee warns about the payment', async () => {
    const payload = { ...samplePayload('event_reminder_24h'), payment_status: 'pending', payment: { amount_due: 1250 } };
    const { text, subject } = await renderKind('event_reminder_24h', payload);
    expect(subject).toMatch(/^Yarın, saat 09\.30: /);
    expect(text).toContain('Ödemen henüz tamamlanmadı');
  });

  it('event_changed names exactly what changed', async () => {
    const payload = samplePayload('event_changed');
    expect((await renderKind('event_changed', payload)).subject).toContain('saat ve yer değişti');
    const onlyPlace = { ...payload, old: { ...(payload.new as object), location: 'Eski yer' } };
    expect((await renderKind('event_changed', onlyPlace)).subject).toContain(': yer değişti');
  });

  it('cash confirmations name who received the money', async () => {
    const { text, subject } = await renderKind('payment_confirmed');
    expect(subject).toContain('Elden ödemen teslim alındı');
    expect(text).toContain('Deniz Kaya');
  });

  it('covers every kind in the labels', () => {
    expect(Object.keys(KIND_LABELS).sort()).toEqual([...NOTIFICATION_KINDS].sort());
  });
});

it('English reminder uses English dates and times', async () => {
  const { subject, text } = await renderKind('event_reminder_24h', samplePayload('event_reminder_24h'), 'en');
  expect(subject).toMatch(/^Tomorrow at 09:30: /);
  expect(text).toContain('Saturday, 17 April 2027 · 09:30 – 22:00');
});

it('English payment e-mail keeps the payment code and IBAN', async () => {
  const { text, subject } = await renderKind('payment_due', samplePayload('payment_due'), 'en');
  expect(subject).toContain("You're registered");
  expect(text).toContain('KPD-7F3A');
  expect(text).toContain('TR12 0006 4000 0011 2345 6789 01');
  expect(text).toContain('₺1,250');
});

/**
 * Supabase sends auth e-mails itself and has one template per type, so both languages go in one
 * file behind a Go template condition on the user's metadata (`locale: "en"`), Turkish otherwise.
 */
export function bilingualTemplate(tr: string, en: string) {
  return `{{ if and .Data .Data.locale (eq .Data.locale "en") }}${en}{{ else }}${tr}{{ end }}`;
}

describe('Supabase auth templates', () => {
  const kinds: AuthEmailKind[] = ['confirm_signup', 'reset_password', 'magic_link', 'email_change'];
  const vars = { actionUrl: '{{ .ConfirmationURL }}', newEmail: '{{ .NewEmail }}', baseUrl: '{{ .SiteURL }}' };
  it.each(kinds)('%s keeps the Supabase template variables in both languages', async (kind) => {
    const tr = await render(React.createElement(AuthEmail, { ...vars, kind, locale: 'tr' }));
    const en = await render(React.createElement(AuthEmail, { ...vars, kind, locale: 'en' }));
    for (const html of [tr, en]) {
      expect(html).toContain('{{ .ConfirmationURL }}');
      if (kind === 'email_change') expect(html).toContain('{{ .NewEmail }}');
    }
    expect(en).toContain(AUTH_COPY.en[kind].title.replace("'", '&#x27;'));
    expect(tr).toContain(AUTH_COPY.tr[kind].title);
    if (OUT) {
      const dir = path.join(process.cwd(), 'supabase', 'templates');
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, `${kind}.html`), bilingualTemplate(tr, en));
      writeFileSync(
        path.join(dir, `${kind}.subject.txt`),
        bilingualTemplate(AUTH_COPY.tr[kind].subject, AUTH_COPY.en[kind].subject) + '\n'
      );
    }
  });
});
