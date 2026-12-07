# Copilot için proje kuralları (Buluşuruz)

Bu dosyayı GitHub Copilot (coding agent, code review ve chat) her görevde okur. Görev listesi: `docs/copilot-gorevleri.md`.
Bu projede iş, bir **koordinatör** ve her görev için ayrı bir **iş kolu** düzeniyle yürür. Sen bir iş kolusun: bir issue = bir görev = bir dal = bir PR. Kararları Arjen verir; sen kanıtla çalışır, açıkça raporlarsın.

## 1. İletişim

- Issue yorumları, PR başlığı, PR açıklaması ve commit mesajları **Türkçe**. Kod tanımlayıcıları İngilizce kalabilir.
- Sade cümleler kur. Önce sonucu yaz, sonra ayrıntıyı.
- **Belirsizlikte tahmin yürütme.** İki makul okuma varsa daha güvenli olanı yap ve PR açıklamasındaki "Sorular" bölümüne yaz. Görevi tamamen değiştiren bir belirsizlikte kod yazmadan issue'ya soru yorumu bırak ve dur.
- Bir iddiada bulunuyorsan dayanağını ver: dosya yolu ve satır, komut çıktısı, test adı. "Muhtemelen çalışır" yazma; ya denedin ya da "denenmedi" diye yaz.

## 2. Ürün ve marka

- Ürün adı **Buluşuruz** (`APP_NAME`, `src/lib/brand.ts`). Bağımsız, kişisel bir etkinlik yönetim uygulaması.
- **Hiçbir üniversite, fakülte veya kurum adı yazma.** Kod, yorum, test verisi, doküman, commit mesajı ve PR metni dahil. Yeni logo veya kurum görseli ekleme. Repo adındaki `ku-` önekini metinlerde kullanma; yeni bir önek gerekiyorsa `bz-` kullan.
- Arayüz metni önce Türkçe, sonra İngilizce (`{ tr: {...}, en: {...} }` + `useLocalizedStrings`). Kullanıcıya görünen hata metinleri `src/lib/i18n/error-messages.ts` üzerinden gelir (yeni kodu hem `tr` hem `en` ile ekle); ham hata mesajını kullanıcıya gösterme.
- Tasarım: `bz-*` sınıfları ve `ink/grape/sun/mint/blush/canvas` renk token'ları (`src/app/globals.css`, `tailwind.config.ts`). Yeni renk paleti uydurma, sınıf içinde `[#xxxxxx]` hex yazma.

## 3. Maliyet ve bakım

- Çalışma maliyeti **sıfır** kalmalı: Vercel Hobby, Supabase Free, Resend Free (günde 100 e-posta, uygulamanın bütçesi 70), cron-job.org, GitHub Actions, Sentry Developer, Cloudflare Turnstile.
- Yeni ücretli servis, yeni harici hesap gerektiren servis, büyük sürüm yükseltmesi ekleme. Yeni bağımlılık yalnızca görev açıkça izin verirse (görevde paket adı yazar).
- Elle yapılacak iş bırakma: tekrarlayan her iş ya veritabanı fonksiyonu + `automation_hooks` kancası (15 dakikalık bakım işi çalıştırır) ya da var olan bir cron rotası olsun. Yeni cron rotası ekleme; Vercel Hobby cron'u günde bir kez çalıştırır, bizdeki tetikleyici cron-job.org'dur ve onu Arjen kurar.
- Ağır iş (OCR, PDF) istek başına sınırlı kalsın. Bir rotanın `maxDuration` değerini görev açıkça söylemedikçe artırma.

## 4. Mimari kuralları

- Next.js 15.5 App Router, React 18, TypeScript strict, Tailwind 3, Supabase (Auth + Postgres + Storage), Resend, Vitest, Node 22.
- Roller: `admin`, `staff`, `student` (`src/lib/auth/roles.ts`). Görevli yetkisi etkinlik bazlıdır (`event_staff_assignments`, `is_event_staff`). Her API rotası `requireRole()` (`src/lib/auth/require-role.ts`) ile başlar.
- **Veri katmanı (`src/lib/data/`)**, ayrıntı `src/lib/data/README.md`:
  - Rota: `requireRole` → `getDb()` → `src/lib/data/<alan>.ts` fonksiyonu. Bileşende iş kuralı yok.
  - Alan modülleri ilk argüman olarak `db: Db` alır, ham satır değil arayüz biçiminde nesne döner.
  - Hata: `return dataErrorResponse(error, 'Türkçe yedek mesaj')`. Ham veritabanı mesajı istemciye gitmez.
  - Birden fazla tabloya yazma her zaman bir RPC ile olur; TypeScript'ten iki tabloya ayrı ayrı yazma.
  - Etkinlik okumaları yalnızca `events-read.ts` üzerinden. Etkinlik kimliği URL'de UUID veya slug olabilir.
  - Service role (`createAdminClient`) yalnızca görev açıkça izin verirse ve yalnızca sunucuda.
  - Eski bellek depolarını (`src/lib/**/*-store.ts`, `src/lib/demo/*`) yeni koddan import etme.
  - Tarihler İstanbul saatine göre: `formatTrDateIstanbul`; UTC ISO dizesini kesip tarih yapma.
- **E-posta:** uygulama kodu e-posta göndermez. Veritabanı tetikleyicileri `notification_outbox`'a yazar, cron gönderir. Yeni e-posta türü = `notification_kinds` satırı (migration'da) + `src/emails/` şablonu + `src/lib/email/registry.tsx` satırı. Doğrudan Resend çağrısı ekleme. Testlerde Resend'i asla çağırma.
- **Sırlar:** anahtar, token, şifre, gerçek e-posta adresi, telefon, proje kimliği, alan adı koda, teste, loga, dokümana veya PR'a yazılmaz. Test verisi uydurma ve nötr olsun (`test-secret`, `ogrenci@example.com`). Yeni ortam değişkeni gerekiyorsa `.env.example`'a yalnızca adını ve açıklamasını sona ekle, değer yazma; PR'da "Arjen yapacak" listesine Vercel'e ekleneceğini yaz.
- `CHECKIN_TOKEN_SECRET` asla değişmemeli (verilmiş geçiş kartları bozulur). Bu sırla ilgili mantığa görev açıkça istemedikçe dokunma.
- `src/types/database.ts` elle düzenlenmez; migration eklediysen PR'da "Arjen yapacak: tipleri yeniden üret" yaz, ya da görev izin veriyorsa yalnızca yeni tabloların türlerini mevcut biçime uygun ekle.

## 5. Veritabanı ve migration kuralları

Canlı veritabanına, Supabase projesine, Vercel'e ve sırlara **erişimin yok** ve olmayacak. Migration'ı sen yazarsın, canlıya Arjen uygular.

- Canlıda uygulanmış numaralar: **001–015**. 012 ve 013 canlıda başka bir daldan uygulandı ve `main`'de dosyası yok: **012 ve 013 numaralarını asla kullanma.**
- Görevlere ayrılmış numaralar: 016 KVKK-01, 017 PWA-01, 018 CERT-01, 019 PAYCARD-01, 020 ORG-01, 021 REP-01. Yalnızca görevinde yazan numarayı kullan. Başlamadan önce `ls supabase/migrations` ile o numaranın boş olduğunu doğrula; doluysa dur ve issue'ya yaz.
- Bir migration görevinde şu dört dosyayı birlikte yaz: `supabase/migrations/0NN_ad.sql`, `supabase/rollback/0NN_down.sql`, `supabase/tests/0NN_ad.sql`, gerekirse `supabase/README.md` hata kodları.
- Migration idempotent olsun (`create ... if not exists`, `create or replace`, `drop policy if exists`), tek transaction içinde çalışsın, eski migration dosyalarını **değiştirme** (yeni sürüm gerekiyorsa yeni dosyada `create or replace`).
- Her yeni tabloda RLS açık, politikalar açık. `security definer` fonksiyonlarda `set search_path = public` (veya boş) ve `revoke execute ... from public, anon` sonra gereken role `grant`. Yeni tablo ve fonksiyonları `supabase/tests/006_007_rls.sql` ve `008_010_payments_rls.sql`'deki izin listelerine eklemen gerekebilir; test kırılırsa listeyi güncelle, testi kapatma.
- Tekrarlayan iş: `fn() returns jsonb` yaz ve `automation_hooks` tablosuna `insert ... on conflict do nothing` ile kaydet. Zaman testleri için `app.clock` ayarını kullan (`supabase/tests/014_automation.sql` örnek).
- `npm run test:db` (CI'da Postgres 16 üzerinde up/down/up) yeşil olmalı.
- PR açıklamasına mutlaka şu bölümü koy:

  > **Arjen yapacak: SQL Editor**
  > 1. Supabase → SQL Editor'de `supabase/migrations/0NN_ad.sql` dosyasının tamamını çalıştır.
  > 2. Kontrol: `<tek satırlık doğrulama sorgusu ve beklenen sonuç>`
  > 3. Geri alma gerekirse: `supabase/rollback/0NN_down.sql`.
  > Kod bu migration uygulanmadan `main`'e girerse ne olur: `<davranış>`.

- Kod, migration uygulanmadan da çökmemeli: fonksiyon veya tablo yoksa özellik kapalı gibi davransın veya anlaşılır bir hata versin (örnek: `src/lib/bot/rate-limit.ts` fail-open).

## 6. Dokunma

- `.github/workflows/backup.yml`, `scripts/db/`, `docs/ops/` (yedekleme) yalnızca görev açıkça söylerse.
- `supabase/migrations/001–015` ve ilgili rollback dosyaları.
- Başka bir görevin "Dokunulacak dosyalar" listesindeki dosyalar. Görevinin listesi dışına çıkman gerekirse en küçük değişikliği yap ve PR'da nedenini yaz.
- `.github/copilot-instructions.md` ve `docs/copilot-gorevleri.md` (bunları koordinatör günceller; sen yalnızca görevin bitince kendi satırının durumunu "PR açık" yapabilirsin).
- ESLint kurallarını kapatma, testi `skip` etme, testi geçsin diye beklentiyi gevşetme.

## 7. Dal, commit, PR

- Dal: Copilot'un açtığı `copilot/...` dalı. `main`'e doğrudan itme yok; birleştirmeyi Arjen yapar.
- Küçük ve anlamlı commit'ler. Başlık: `<GÖREV-KODU>: <ne yaptın>` (ör. `CP-12: ödemeleri Supabase'e taşı`).
- `tests/security/route-matrix.ts` **yalnızca sona ekleme**. Var olan satırı silme veya değiştirme. Yeni veya değişen her API rotasının satırlarını ekle.
- PR açıklaması şu başlıkları taşır (boşsa "Yok" yaz):
  1. **Ne değişti** (madde madde, dosya yollarıyla)
  2. **Neden** (issue'daki amaca bağla)
  3. **Nasıl test edildi** (komutlar ve sonuçları; UI değiştiyse 375 px ve 1280 px ekran görüntüsü)
  4. **Riskler** (geri alma yolu dahil)
  5. **Arjen yapacak** (SQL Editor, Vercel ortam değişkeni, cron-job.org, Supabase panel ayarı; her biri adım adım)
  6. **Sorular** (tahmin etmek yerine sorduğun şeyler)
  7. **Diğer görevlere notlar** (başka görevin dosyasında bulduğun sorun)

## 8. Bitirmeden önce (hepsi geçmeli)

```bash
npm ci
npm run typecheck
npx next lint
npm test
npm run test:db   # SQL'e dokunduysan; yerel Postgres 16 ister, CI'da her zaman çalışır
npx next build    # .github/workflows/ci.yml içindeki sahte env değerleriyle
```

Kırmızı CI ile PR'ı "hazır" yapma. Bir test senin değişikliğinle ilgisiz kırılıyorsa düzeltme; PR'da "Diğer görevlere notlar" altında yaz.
