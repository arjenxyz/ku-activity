/** Yasal metinler: içerik, yer tutucu doldurma ve sürüm eşlemesi. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_KVKK_CONSENT_VERSION } from '@/lib/auth/signup';
import { LEGAL_DOCS, LEGAL_LINKS, LEGAL_VERSION, resolveLegalDoc } from '@/lib/legal';
import { applyFacts, factReplacements, LEGAL_FACTS } from '@/lib/legal/facts';
import { countPlaceholders, parseInline } from '@/lib/legal/inline';

describe('parseInline', () => {
  it('splits bold, code and nested placeholders', () => {
    expect(parseInline('a **b [c]** `x_[y]` [d [e] f] g')).toEqual([
      { k: 'text', v: 'a ' },
      { k: 'bold', children: [{ k: 'text', v: 'b ' }, { k: 'placeholder', v: '[c]' }] },
      { k: 'text', v: ' ' },
      { k: 'code', v: 'x_[y]' },
      { k: 'text', v: ' ' },
      { k: 'placeholder', v: '[d [e] f]' },
      { k: 'text', v: ' g' },
    ]);
  });

  it('does not count brackets inside code', () => {
    expect(countPlaceholders('`sb-[id]-auth-token` and [fill]')).toBe(1);
  });
});

describe('legal documents', () => {
  it('has the four public documents with sections and links', () => {
    expect(Object.keys(LEGAL_DOCS).sort()).toEqual(['aydinlatma', 'cerez', 'gizlilik', 'kosullar']);
    for (const link of LEGAL_LINKS) {
      const doc = LEGAL_DOCS[link.key];
      expect(doc.path).toBe(link.path);
      expect(doc.sections.length).toBeGreaterThan(2);
    }
  });

  it('never names the old institution', () => {
    expect(JSON.stringify(LEGAL_DOCS)).not.toMatch(/kastamonu/i);
  });

  it('lists the cookie notice storage key in the cookie policy', () => {
    expect(JSON.stringify(LEGAL_DOCS.cerez)).toContain('bz_cookie_notice');
  });

  it('records the same version on sign-up as the published text', () => {
    expect(DEFAULT_KVKK_CONSENT_VERSION).toBe(LEGAL_VERSION);
    expect(resolveLegalDoc('aydinlatma', {} as NodeJS.ProcessEnv).version).toBe(LEGAL_VERSION);
  });

  it('shows open placeholders as a draft while facts are empty', () => {
    const doc = resolveLegalDoc('aydinlatma', {} as NodeJS.ProcessEnv);
    expect(doc.openPlaceholders).toBeGreaterThan(0);
    expect(doc.effective).toBe('[yayın tarihi]');
  });

  it('fills shared placeholders from facts', () => {
    const map = factReplacements(
      { ...LEGAL_FACTS, controllerName: 'Ad Soyad', contactEmail: 'kvkk@ornek.test', effectiveDate: '1 Ocak 2027' },
      { NEXT_PUBLIC_APP_URL: 'https://ornek.test/' } as unknown as NodeJS.ProcessEnv,
    );
    expect(applyFacts('[veri sorumlusunun adı soyadı] · [iletişim e-postası] · [kvkk başvuru e-postası]', map)).toBe(
      'Ad Soyad · kvkk@ornek.test · kvkk@ornek.test',
    );
    expect(map['[site adresi]']).toBe('https://ornek.test');
    expect(map['[il]']).toBeUndefined();
  });
});
