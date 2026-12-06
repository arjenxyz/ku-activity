import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as React from 'react';
import { render } from 'react-email';
import { describe, expect, it } from 'vitest';
import AuthEmail, { type AuthEmailKind } from '@/emails/auth-email';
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

async function renderKind(kind: (typeof NOTIFICATION_KINDS)[number], payload = samplePayload(kind)) {
  const built = buildEmail(kind, payload, {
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
  it.each(NOTIFICATION_KINDS)('%s renders clean Turkish HTML and text', async (kind) => {
    const { subject, html, text } = await renderKind(kind);
    expect(subject.length).toBeGreaterThan(8);
    expect(subject.length).toBeLessThanOrEqual(90);
    for (const bad of ['undefined', 'NaN', 'Invalid Date', '[object Object]', 'null']) {
      expect(html).not.toContain(bad);
      expect(text).not.toContain(bad);
    }
    expect(html).toContain('lang="tr"');
    expect(text).toContain('Merhaba Ayşe');
    expect(html).toContain('Buluşuruz');
    // never the university or old brand
    expect(html.toLowerCase()).not.toMatch(/kastamonu|crewledger/);
    // Gmail clips messages over ~102 KB
    expect(Buffer.byteLength(html, 'utf8')).toBeLessThan(100_000);

    const optional = Boolean(OPTIONAL_KIND_CATEGORY[kind]);
    expect(html.includes('/api/notifications/unsubscribe')).toBe(optional);

    if (OUT) {
      mkdirSync(OUT, { recursive: true });
      writeFileSync(path.join(OUT, `${kind}.html`), html);
      writeFileSync(path.join(OUT, `${kind}.txt`), `Konu: ${subject}\n\n${text}`);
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

describe('Supabase auth templates', () => {
  const kinds: AuthEmailKind[] = ['confirm_signup', 'reset_password', 'magic_link', 'email_change'];
  it.each(kinds)('%s keeps the Supabase template variables', async (kind) => {
    const html = await render(
      React.createElement(AuthEmail, {
        kind,
        actionUrl: '{{ .ConfirmationURL }}',
        newEmail: '{{ .NewEmail }}',
        baseUrl: '{{ .SiteURL }}',
      })
    );
    expect(html).toContain('{{ .ConfirmationURL }}');
    if (kind === 'email_change') expect(html).toContain('{{ .NewEmail }}');
    if (OUT) {
      const dir = path.join(process.cwd(), 'supabase', 'templates');
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, `${kind}.html`), html);
    }
  });
});
