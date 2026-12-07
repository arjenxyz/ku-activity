import { render } from 'react-email';
import { describe, expect, it } from 'vitest';
import { buildEmail, samplePayload, SAMPLE_NOW } from '@/lib/email/registry';

const ctx = (locale: 'tr' | 'en') => ({
  locale,
  baseUrl: 'https://bulusuruz.example',
  fullName: 'Ayşe Yılmaz',
  preferencesUrl: null,
  unsubscribeUrl: null,
  now: SAMPLE_NOW,
});

describe('automation e-mails', () => {
  it('explains an automatic cancellation for a missed payment', async () => {
    const payload = { ...samplePayload('registration_cancelled'), by_admin: false, refund_pending: false, amount_paid: 0,
      reason: 'payment_timeout', payment_deadline_hours: 72 };
    const tr = await render(buildEmail('registration_cancelled', payload, ctx('tr')).element, { plainText: true });
    expect(tr).toContain('72 saat içinde gelmediği için');
    expect(tr).not.toContain('etkinlik ekibi tarafından');
    const en = await render(buildEmail('registration_cancelled', payload, ctx('en')).element, { plainText: true });
    expect(en).toContain('within 72 hours');
  });

  it('keeps the admin wording for manual cancellations', async () => {
    const tr = await render(buildEmail('registration_cancelled', samplePayload('registration_cancelled'), ctx('tr')).element,
      { plainText: true });
    expect(tr).toContain('etkinlik ekibi tarafından');
  });

  it.each(['database_size', 'storage_size', 'email_budget'] as const)('renders the %s ops alert', async (alert) => {
    const built = buildEmail('ops_alert', { ...samplePayload('ops_alert'), alert, email_full_days: 3 }, ctx('tr'));
    expect(built.subject).toMatch(/^Sistem uyarısı: /);
    const text = await render(built.element, { plainText: true });
    expect(text).toContain('https://bulusuruz.example/admin');
    expect(text).not.toMatch(/undefined|NaN/);
  });
});
