/**
 * Yasal metinlerde birden çok yerde geçen bilgiler. Bir değeri doldurduğunda, metinlerde onunla
 * eşleşen tüm `[yer tutucu]` ifadeleri otomatik olarak bu değerle değiştirilir.
 *
 * Boş (null) bırakılan bilgi sayfada vurgulu yer tutucu olarak kalır ve sayfanın başında
 * "taslak" uyarısı gösterilir. Uydurma bilgi yazma: yalnızca gerçek ve doğrulanmış değerleri gir.
 */
export type LegalFacts = {
  /** Veri sorumlusunun adı soyadı */
  controllerName: string | null;
  /** Tebligat adresi */
  postalAddress: string | null;
  /** KVKK başvuruları ve genel iletişim için e-posta adresi */
  contactEmail: string | null;
  /** KEP adresi (yoksa null bırak ve metindeki KEP satırını hukukçuyla birlikte kaldır) */
  kepAddress: string | null;
  /** Uyuşmazlıklarda yetkili il */
  courtCity: string | null;
  /** Metinlerin yürürlük (yayın) tarihi, ör. "15 Aralık 2026" */
  effectiveDate: string | null;
};

export const LEGAL_FACTS: LegalFacts = {
  controllerName: null,
  postalAddress: null,
  contactEmail: null,
  kepAddress: null,
  courtCity: null,
  effectiveDate: null,
};

/** Site adresi: NEXT_PUBLIC_APP_URL ayarlıysa oradan gelir. */
function siteUrl(env: NodeJS.ProcessEnv): string | null {
  const value = (env.NEXT_PUBLIC_APP_URL || env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  return /^https?:\/\//.test(value) ? value : null;
}

/** Metinlerde geçen yer tutucu → değer eşlemesi (yalnızca dolu olanlar). */
export function factReplacements(
  facts: LegalFacts = LEGAL_FACTS,
  env: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const pairs: Array<[string[], string | null]> = [
    [['[veri sorumlusunun adı soyadı]'], facts.controllerName],
    [['[tebligat adresi]'], facts.postalAddress],
    [['[kvkk başvuruları için e-posta adresi]', '[kvkk başvuru e-postası]', '[iletişim e-postası]'], facts.contactEmail],
    [['[KEP adresi, varsa]'], facts.kepAddress],
    [['[il]'], facts.courtCity],
    [['[yayın tarihi]'], facts.effectiveDate],
    [['[site adresi]'], siteUrl(env)],
  ];
  const map: Record<string, string> = {};
  for (const [tokens, value] of pairs) {
    const clean = value?.trim();
    if (!clean) continue;
    for (const token of tokens) map[token] = clean;
  }
  return map;
}

export function applyFacts(text: string, replacements: Record<string, string>): string {
  let out = text;
  for (const [token, value] of Object.entries(replacements)) out = out.split(token).join(value);
  return out;
}
