import { LEGAL_DOCS } from './content';
import { applyFacts, factReplacements } from './facts';
import { countPlaceholders } from './inline';
import type { LegalBlock, LegalDoc, LegalDocKey } from './types';
import { LEGAL_VERSION } from './version';

export { LEGAL_DOCS, LEGAL_VERSION };
export type { LegalBlock, LegalDoc, LegalDocKey };

/** Footer, kayıt formu ve sayfalar arası gezinme için sıralı liste. */
export const LEGAL_LINKS: Array<{ key: LegalDocKey; label: string; path: string }> = [
  { key: 'aydinlatma', label: 'KVKK Aydınlatma Metni', path: '/kvkk' },
  { key: 'gizlilik', label: 'Gizlilik Politikası', path: '/gizlilik' },
  { key: 'kosullar', label: 'Kullanım Koşulları', path: '/kullanim-sartlari' },
  { key: 'cerez', label: 'Çerez Politikası', path: '/cerez' },
];

function mapBlock(block: LegalBlock, fn: (s: string) => string): LegalBlock {
  switch (block.t) {
    case 'p':
      return { t: 'p', text: fn(block.text) };
    case 'ul':
      return { t: 'ul', items: block.items.map(fn) };
    case 'quote':
      return { t: 'quote', items: block.items.map(fn) };
    case 'table':
      return { t: 'table', head: block.head.map(fn), rows: block.rows.map((r) => r.map(fn)) };
  }
}

function blockTexts(block: LegalBlock): string[] {
  switch (block.t) {
    case 'p':
      return [block.text];
    case 'ul':
    case 'quote':
      return block.items;
    case 'table':
      return [...block.head, ...block.rows.flat()];
  }
}

export type ResolvedLegalDoc = LegalDoc & {
  version: string;
  effective: string;
  /** Doldurulmamış yer tutucu sayısı; 0'dan büyükse sayfa "taslak" uyarısı gösterir. */
  openPlaceholders: number;
};

/** facts.ts değerlerini uygular ve kalan yer tutucuları sayar. */
export function resolveLegalDoc(key: LegalDocKey, env: NodeJS.ProcessEnv = process.env): ResolvedLegalDoc {
  const doc = LEGAL_DOCS[key];
  const replacements = factReplacements(undefined, env);
  const fn = (s: string) => applyFacts(s, replacements);
  const intro = doc.intro.map((b) => mapBlock(b, fn));
  const sections = doc.sections.map((s) => ({ title: fn(s.title), blocks: s.blocks.map((b) => mapBlock(b, fn)) }));
  const effective = fn('[yayın tarihi]');
  const all = [...intro, ...sections.flatMap((s) => s.blocks)].flatMap(blockTexts);
  const openPlaceholders = all.reduce((n, s) => n + countPlaceholders(s), 0) + countPlaceholders(effective);
  return { ...doc, intro, sections, version: LEGAL_VERSION, effective, openPlaceholders };
}
