# Yasal metinler

Sayfalar: `/kvkk` (Aydınlatma Metni), `/gizlilik`, `/kullanim-sartlari` (kısa adres `/kosullar`), `/cerez` (`/cerezler`).
Hepsi `src/components/legal/LegalDocument.tsx` ile `src/lib/legal/` içeriğinden üretilir.

## Yayından önce

1. `src/lib/legal/facts.ts` içindeki boş değerleri gerçek bilgilerle doldur (ad soyad, tebligat adresi,
   başvuru e-postası, KEP, yetkili il, yürürlük tarihi). Site adresi `NEXT_PUBLIC_APP_URL` ortam değişkeninden gelir.
2. Kalan `[köşeli parantez]` notlarını `src/lib/legal/content.ts` içinde hukukçuyla birlikte kapat.
   Hiç yer tutucu kalmayınca sayfalardaki "Taslak" uyarısı kendiliğinden kalkar.

## Metni değiştirince

- `src/lib/legal/version.ts` içindeki `LEGAL_VERSION` tarihini güncelle. Kayıtta bu sürüm saklanır:
  Aydınlatma Metni okundu bilgisi `profiles.kvkk_consent_version` + `kvkk_consent_at`, Kullanım Koşulları kabulü
  `auth.users.raw_user_meta_data.terms_version` + `terms_accepted_at`.
- Yeni bir çerez veya tarayıcı depolaması eklersen Çerez Politikası tablosuna satır ekle.
  Zorunlu olmayan bir çerez eklenirse önce açık rıza alınmalıdır (çerez notu yalnızca bilgilendirmedir).

## Kayıt formu

İki ayrı zorunlu kutu: "Aydınlatma Metni'ni okudum" (rıza değil) ve "Kullanım Koşulları'nı okudum ve kabul ediyorum".
Sunucu tarafı kontrol: `validateSignup` (`kvkkConsent`, `termsAccepted`).
