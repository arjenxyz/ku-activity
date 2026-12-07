export type LegalDocKey = 'aydinlatma' | 'gizlilik' | 'kosullar' | 'cerez';

export type LegalBlock =
  | { t: 'p'; text: string }
  | { t: 'ul'; items: string[] }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'quote'; items: string[] };

export type LegalSection = { title: string; blocks: LegalBlock[] };

export type LegalDoc = {
  slug: LegalDocKey;
  title: string;
  path: string;
  intro: LegalBlock[];
  sections: LegalSection[];
};
