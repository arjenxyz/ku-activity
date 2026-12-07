# GitHub Copilot görev listesi

Bu dosyadaki her görev **tek başına bir GitHub issue** olarak verilebilir ve Copilot'a (coding agent) atanabilir. Görevler canlı veritabanına, Supabase'e, Vercel'e veya sırlara dokunmaz; yalnızca repo kodu, testler ve dokümanla çalışır. Genel kurallar `.github/copilot-instructions.md` içinde, Copilot bunları her görevde kendisi okur.

Son kontrol: 2026-12-07, `main` @ `9a587dc`. Bölüm 1 (CP-01..CP-11) küçük temizlik işleri, Bölüm 2 (CP-12..CP-30) plandaki kalan büyük işler, Bölüm 3 Copilot'un yapamadığı ve Arjen ile Claude'un yaptığı işler.

## Nasıl kullanılır

1. GitHub'da **New issue** aç.
2. Başlığa görevin `Issue başlığı` satırını, gövdeye görevin **tamamını** (başlıktan bir sonraki göreve kadar) yapıştır.
3. Issue'yu **Copilot**'a ata. Copilot bir dal açar, PR hazırlar ve seni inceleyici olarak ekler.
4. PR'da CI (typecheck, lint, test, test:db, build) yeşil olmadan birleştirme.
5. Aynı anda en fazla 3-4 Copilot görevi aç. "Çakışma" satırında aynı dosyaya dokunan görevler yazıyor; onları aynı anda açma.

## Şu an başka yerde yürüyen işler (Copilot'a verme)

Otomasyonun veritabanı kısmı (AUTO-01, 014'ün ikinci yarısı) Claude ile yürüyor. Takvim (CAL-01), bot koruması (BOT-01) ve bekleme listesi (WAIT-01) `main`'de. QR check-in'in Supabase'e taşınması (QR-01) ve dekont depolama (RCPT-01) için hazır kod var ama henüz `main`'de değil (Bölüm 3, A-1); onlara bağlı görevler "Bekliyor" diye işaretli.

## Özet

| Kod | Görev | Boyut | Durum |
|---|---|---|---|
| CP-01 | Eski `/forum` sayfasını kaldır | Küçük | Hazır |
| CP-02 | Görevlinin (staff) `/profil` sayfasına girebilmesi | Orta | Hazır |
| CP-03 | `docs/mimari.md`'yi güncel duruma getir | Küçük | Hazır |
| CP-04 | Lint uyarılarını sıfırla, CI'da uyarıya izin verme | Küçük | Hazır |
| CP-05 | Biçimlendirme ve cihaz yardımcılarına birim test | Küçük | Hazır |
| CP-06 | API doğrulama ve hata yardımcılarına birim test | Küçük | Hazır |
| CP-07 | Erişilebilirlik: görsel alt metni ve ikon düğmeleri | Küçük | Hazır |
| CP-08 | Dil altyapısındaki eski proje kalıntılarını temizle | Orta | Hazır |
| CP-09 | Üst menü, alt bilgi ve `/profil` metinlerini TR/EN yap | Orta | CP-08'den sonra |
| CP-10 | Paket adı, README ve kurulum dokümanı tutarlılığı | Küçük | Hazır |
| CP-11 | Onay kodundaki `KU-` önekini kaldır | Küçük | Bekliyor: QR-01 |

---

## CP-01: Eski `/forum` sayfasını kaldır

**Issue başlığı:** `CP-01: Eski /forum kayıt sayfasını kaldır`

**Amaç.** `src/app/forum/page.tsx` eski prototipten kalan, hiçbir yere veri göndermeyen sahte bir "Kayıt ol" formu. Hiçbir sayfa ona bağlantı vermiyor. Gerçek kayıt `/login` içindeki Supabase Auth akışıyla yapılıyor. Sayfa kullanıcıyı yanıltıyor ve bakım yükü.

**Dokunulacak dosyalar.**
- `src/app/forum/page.tsx` (sil)
- `src/middleware.ts`: yalnızca `PUBLIC_PREFIXES` listesindeki `'/forum'` satırı
- `next.config.ts`: `/forum` için `/login`'e kalıcı yönlendirme (`redirects()`), eski bağlantılar kırılmasın

**Yapılacaklar.**
1. Silmeden önce `grep -rn "forum" src tests docs public` ile başka kullanım olmadığını doğrula. Sayfanın kullandığı yardımcılar (`src/lib/faculty.ts`, `src/lib/calling-codes.ts`, `FormSelect` vb.) başka yerde kullanılıyorsa **silme**.
2. Sadece bu sayfanın kullandığı bir dosya kalırsa PR açıklamasında listele, silme.
3. `/forum` ve `/forum/...` isteklerini `/login`'e 308 ile yönlendir.

**Kabul kriteri.**
- `/forum` açıldığında `/login`'e yönleniyor.
- `grep -rn "'/forum'" src` yalnızca `next.config.ts` yönlendirmesini gösteriyor.
- typecheck, lint, `npm test` geçiyor.

**Yapma.** `src/lib/faculty.ts` veya `src/lib/auth/field-checks.ts` içeriğini değiştirme. Kayıt akışına (`/login`, `src/lib/auth/signup.ts`) dokunma.

**Çakışma.** BOT-01 `src/middleware.ts`'e dokunabilir; diff yalnızca tek satır olsun.

---

## CP-02: Görevlinin (staff) `/profil` sayfasına girebilmesi

**Issue başlığı:** `CP-02: Görevliler /profil sayfasını açabilsin (ad ve iki adımlı doğrulama)`

**Amaç.** `src/middleware.ts` `/profil`'i yalnızca `student` ve `admin`'e açıyor; görevli (staff) `/staff`'a geri atılıyor. Görevlinin kendi bilgilerini görebileceği ve iki adımlı doğrulamayı (`MfaSettings`) yönetebileceği bir yer yok.

**Dokunulacak dosyalar.**
- `src/middleware.ts`: yalnızca `/profil` için rol koşulu
- `src/app/profil/page.tsx`
- Gerekirse yeni bileşen `src/components/profile/StaffProfileCard.tsx`
- `src/components/home/HomeHeader.tsx`: yalnızca "Profil" bağlantısının hangi rollere gösterildiği (görevliye de göster)
- Test: `tests/auth/profile-page-access.test.ts` (yeni) veya middleware için mevcut test düzeni

**Yapılacaklar.**
1. Middleware'de `/kayitlarim` ve `/qr` öğrenciye özel kalsın; yalnızca `/profil` için `staff`'ı da kabul et.
2. `/profil` sayfasında rol `student` ise bugünkü `StudentProfileForm` aynen kalsın. Rol `staff` ise öğrenci formunu **gösterme**; yerine ad, e-posta ve rolü salt okunur gösteren küçük bir kart ve altında `MfaSettings` göster. Rolü sunucuda `getSiteSession()` (`src/lib/auth/get-site-session.ts`) ile oku.
3. `PATCH /api/profile` öğrenciye özel kalır; görevli için düzenleme ekleme.
4. Metinler TR/EN olsun (`useLocalizedStrings`, örnek: `src/app/auth/confirmed/page.tsx`).

**Kabul kriteri.**
- Görevli oturumuyla `/profil` 200 dönüyor, öğrenci formu görünmüyor, `MfaSettings` görünüyor.
- Öğrenci ve admin için davranış aynı.
- Oturumsuz istek `/login`'e gidiyor.
- Yeni testler ve mevcut testler geçiyor.

**Yapma.** `src/app/api/profile/route.ts` yetkilerini değiştirme. `src/lib/auth/mfa.ts` kurallarını değiştirme. Route-matrix'te var olan satırı değiştirme.

**Çakışma.** CP-01 ve BOT-01 de `src/middleware.ts`'e dokunur; CP-01 ile aynı anda açma.

---

## CP-03: `docs/mimari.md`'yi güncel duruma getir

**Issue başlığı:** `CP-03: Mimari dokümanını güncel veri katmanına göre yenile`

**Amaç.** `docs/mimari.md` hâlâ "etkinlikler ve kayıtlar bellekte tutuluyor" ve "demo çerezi" diyor. Etkinlikler (EVT-01) ve kayıtlar (REG-01) Supabase'e taşındı, demo yalnızca `DEMO_MODE=true` ile açılıyor, e-posta, izleme ve yedekleme eklendi.

**Dokunulacak dosyalar.** Yalnızca `docs/mimari.md`.

**Yapılacaklar.** Kodu okuyarak (tahminle değil) şu bölümleri yaz veya güncelle, her iddiaya dosya yolu ver:
1. Roller ve oturum: Supabase Auth, `profiles.role`, `requireRole()`, demo modu (`DEMO_MODE`, `src/lib/demo/`), geliştirici görünümü (`src/lib/auth/developer.ts`), admin için TOTP iki adımlı doğrulama (`src/lib/auth/mfa.ts`).
2. Veri katmanı: `src/lib/data/` (README dahil). Hangi özellik Supabase'den okuyor, hangisi hâlâ `src/lib/**/*-store.ts` içindeki bellek deposunu kullanıyor; dosya dosya tablo.
3. E-posta: `notification_outbox`, cron rotası, `src/emails/`, `src/lib/email/` (ayrıntı için `docs/email-notifications.md`'ye bağlantı).
4. İzleme ve sağlık: `/api/health`, Sentry (`docs/monitoring.md`'ye bağlantı).
5. Yedekleme: `docs/ops/`'a bağlantı.
6. Ödeme, OCR ve QR bölümlerini koda göre düzelt.
7. Sonda "Ücretsiz katmanlar" başlığı: Vercel Hobby, Supabase Free, Resend Free, GitHub Actions; neden önemli olduğu tek cümleyle.

**Kabul kriteri.** Dokümandaki her dosya yolu repoda var (`ls` ile kontrol et). "Bellekte" denen her depo gerçekten hâlâ bir rota veya sayfa tarafından import ediliyor.

**Yapma.** Kod değiştirme. Üniversite adı, gerçek e-posta adresi, proje referans kimliği, alan adı veya sır yazma. Planlanan ama yapılmamış özellikleri yapılmış gibi yazma.

---

## CP-04: Lint uyarılarını sıfırla, CI'da uyarıya izin verme

**Issue başlığı:** `CP-04: Kalan 3 lint uyarısını düzelt ve CI'da --max-warnings=0 kullan`

**Amaç.** `npx next lint` şu uyarıları veriyor:
- `src/app/ekip/page.tsx:40` `<img>` yerine `next/image` (`@next/next/no-img-element`)
- `src/components/i18n/LanguageSwitch.tsx:16` aynı uyarı (bayrak görseli)
- `src/components/auth/FormSelect.tsx:52` `useEffect` bağımlılık listesinde `setMenu` eksik (`react-hooks/exhaustive-deps`)

**Dokunulacak dosyalar.** Yukarıdaki üç dosya, `.github/workflows/ci.yml` (yalnızca Lint adımı), `package.json` (yalnızca `lint` betiği).

**Yapılacaklar.**
1. `FormSelect`: uyarıyı gerçekten düzelt (bağımlılığı ekle veya `setMenu`'yü kararlı hale getir). Davranış değişmemeli: menü açma, kapama, klavye ile seçim aynı çalışmalı.
2. Görseller: dış kaynaklı veya boyutu bilinmeyen görsel için `next/image` gerekiyorsa `next.config.ts` `images.remotePatterns`'a **ekleme**; bunun yerine o satıra gerekçeli `// eslint-disable-next-line @next/next/no-img-element -- <neden>` koy. Yerel ve boyutu bilinen görseller için `next/image` kullan.
3. CI Lint adımını `npx next lint --max-warnings=0` yap; `package.json` `lint` betiğini de aynı yap.

**Kabul kriteri.** `npx next lint --max-warnings=0` çıkış kodu 0. typecheck ve testler geçiyor. Kayıt formundaki açılır seçiciler elle denendiğinde aynı çalışıyor (PR'a kısa not).

**Yapma.** ESLint kuralını dosya veya proje genelinde kapatma. `eslint.config.mjs`'i değiştirme. ESLint veya Next sürümünü yükseltme.

---

## CP-05: Biçimlendirme ve cihaz yardımcılarına birim test

**Issue başlığı:** `CP-05: format, parse-user-agent, calling-codes ve app-url için birim testleri`

**Amaç.** Bu saf modüllerin hiç testi yok: `src/lib/format.ts`, `src/lib/parse-user-agent.ts`, `src/lib/calling-codes.ts`, `src/lib/app-url.ts`.

**Dokunulacak dosyalar.** Yalnızca yeni test dosyaları: `tests/unit/format.test.ts`, `tests/unit/parse-user-agent.test.ts`, `tests/unit/calling-codes.test.ts`, `tests/unit/app-url.test.ts`.

**Yapılacaklar.**
- Mevcut test stilini izle (`tests/unit/phone.test.ts`, `tests/helpers/`). Vitest, `environment: node`.
- `format.ts`: para (TL biçimi, 0, ondalık), tarih ve saat (boş/`null` girdi, geçersiz tarih), `formatFullName`/`splitFullName` (tek kelime, çok kelime, fazla boşluk, Türkçe karakter).
- `parse-user-agent.ts`: iPhone, Android telefon, iPad, Android tablet, masaüstü Chrome/Firefox/Safari/Edge, boş ve `null`.
- `calling-codes.ts`: `findCallingCode`, en uzun önek eşleşmesi (`matchCallingCode`), `callingCodeChoices` sırası ve Türkiye'nin varlığı.
- `app-url.ts`: `NEXT_PUBLIC_APP_URL` ve `NEXT_PUBLIC_SITE_URL` önceliği, sondaki `/`'ın atılması, ikisi de yokken boş dize. `vi.stubEnv` kullan ve her testten sonra geri al.
- Saat dilimine bağlı testler hem `TZ=UTC` hem `TZ=Europe/Istanbul` ile geçmeli.

**Kabul kriteri.** Yeni testler geçiyor; `npx vitest run --coverage` bu dört dosya için satır kapsamını en az %90 gösteriyor (PR'a özet satırını yapıştır).

**Yapma.** Kaynak kodu değiştirme. Bir hata bulursan testi `it.todo` ile bırak ve PR açıklamasında yaz; düzeltmeyi ayrı issue'ya bırak.

---

## CP-06: API doğrulama ve hata yardımcılarına birim test

**Issue başlığı:** `CP-06: api-validation, safe-api-error ve cron-auth için birim testleri`

**Amaç.** Güvenlikle ilgili bu yardımcıların testi yok: `src/lib/api-validation.ts`, `src/lib/safe-api-error.ts`, `src/lib/cron-auth.ts`.

**Dokunulacak dosyalar.** Yalnızca yeni dosyalar: `tests/unit/api-validation.test.ts`, `tests/unit/safe-api-error.test.ts`, `tests/unit/cron-auth.test.ts`.

**Yapılacaklar.**
- `api-validation.ts`: `isUuid`, `parseMonthParam`, `parseDateParam` (geçerli, geçersiz, yanlış tip), `sanitizeOptionalText`/`sanitizeRequiredText` (uzunluk sınırı, boşluk kırpma, kontrol karakterleri), `parsePositiveAmount` (negatif, 0, sınırın üstü, string sayı, `NaN`), push abonelik ayrıştırıcıları.
- `safe-api-error.ts`: `INTERNAL_ERROR_PATTERNS`'daki her desen için (Postgres/PostgREST hataları, JWT, RLS) mesajın kullanıcıya sızmadığını ve 500 + `fallback` döndüğünü; `UNAUTHORIZED`→401, `FORBIDDEN`→403; `SUPABASE_SERVICE_ROLE_KEY` geçen mesajın anahtar adını sızdırmadığını; çok satırlı veya 240 karakterden uzun mesajın 500'e düştüğünü; `apiErrorResponse`'un JSON gövdesini doğrula. `console.error`'ı `vi.spyOn` ile sustur.
- `cron-auth.ts`: `Authorization: Bearer` doğru/yanlış, `x-vercel-cron-secret` doğru/yanlış, `?secret=` sorgu parametresinin **kabul edilmediği**, `CRON_SECRET` yokken yalnızca `NODE_ENV=development`'ta izin.

**Kabul kriteri.** Testler geçiyor, üç dosyada satır kapsamı en az %90. Testlerde gerçek sır yok (`test-secret` gibi uydurma değerler).

**Yapma.** Kaynak kodu değiştirme. Bir güvenlik açığı bulursan testi `it.todo` ile bırak, PR açıklamasında "Güvenlik" başlığıyla yaz.

---

## CP-07: Erişilebilirlik: görsel alt metni ve ikon düğmeleri

**Issue başlığı:** `CP-07: Görsellere alt metin, yalnızca ikon olan düğmelere aria-label ekle`

**Amaç.** Bazı `<img>` etiketlerinde `alt` yok, bazı düğmeler yalnızca ikon içeriyor ve ekran okuyucuya ad vermiyor.

**Dokunulacak dosyalar.** Yalnızca erişilebilirlik özniteliği eklenen bileşenler. Bilinen `alt`'sız görseller:
- `src/components/sponsors/SponsorsShowcase.tsx:50`
- `src/components/admin/AdminSponsorsPanel.tsx:173` ve `:269`
- `src/components/admin/AdminPaymentReviews.tsx:180`
- `src/components/admin/AdminParticipantDetail.tsx:236`

**Yapılacaklar.**
1. Yukarıdaki görsellere anlamlı `alt` ekle (sponsor logosunda sponsor adı; QR görselinde "Nakit ödeme QR kodu" gibi; dekont önizlemesinde "Dekont önizlemesi"). Süs görseline `alt=""`.
2. `src/components` ve `src/app` içinde **yalnızca ikon** içeren (`react-icons` `Fi*` bileşeni olup görünür metni olmayan) `<button>` ve `<a>`'ları bul; her birine Türkçe `aria-label` ekle, ikona `aria-hidden` ver.
3. Modal ve açılır menülerde kapatma düğmesinin `aria-label="Kapat"` olduğundan emin ol.
4. PR açıklamasına değiştirdiğin her öğeyi `dosya:satır` listesiyle yaz.

**Kabul kriteri.** `grep -rn "<img" src | grep -v "alt="` boş. typecheck, lint, test geçiyor. Görsel tasarımda değişiklik yok.

**Yapma.** Stil, düzen veya davranış değiştirme. `ekip/page.tsx` ve `LanguageSwitch.tsx`'teki `<img>` uyarıları CP-04'ün işi.

**Çakışma.** CP-04 ile aynı anda açılabilir; dosyaları ayrı.

---

## CP-08: Dil altyapısındaki eski proje kalıntılarını temizle

**Issue başlığı:** `CP-08: i18n altyapısını TR/EN'e indir, eski proje adlarını kaldır`

**Amaç.** `src/lib/i18n/` ve birkaç dosya önceki bir projeden kaldı: `locale.ts` 15 dil tanımlıyor ama uygulama yalnızca Türkçe ve İngilizce destekliyor (`LanguageSwitch` ikisini filtreliyor). Çerez ve localStorage anahtarı `crewledger_locale`. `strings-registry.ts` ve `useRegistryStrings.ts` hiçbir yerde kullanılmayan boş bir taslak.

**Dokunulacak dosyalar.**
- `src/lib/i18n/locale.ts`, `src/lib/i18n/LocaleProvider.tsx`, `src/lib/i18n/pickStrings.ts`, `src/components/i18n/LanguageSwitch.tsx`
- Silinecek: `src/lib/i18n/strings-registry.ts`, `src/lib/i18n/useRegistryStrings.ts`
- Eski ad kalıntıları: `src/lib/brand.ts` (`CREWLEDGER_APP_ICON`), `src/components/brand/BrandMark.tsx` (`'crewledger'` varyantı), `src/lib/parse-user-agent.ts` (eski uygulama adı eşleşmesi), yorum satırları: `src/components/ui/StatCard.tsx`, `src/lib/serve-app-icon.ts`, `src/app/api/cron/supabase-keepalive/route.ts`
- `src/lib/legal/content.ts`: **yalnızca** çerez politikasındaki çerez adı (`crewledger_locale` → `bz_locale`), başka hiçbir yasal metin değil
- Gerekiyorsa `Locale` türünü kullanan dosyalarda tür düzeltmesi

**Yapılacaklar.**
1. `Locale` türünü `'tr' | 'en'` yap; `LOCALES`, `LOCALE_OPTIONS`, `LOCALE_BCP47` ve diğer tabloları buna indir. `LocaleBundle<T>` artık yalnızca `tr` ve `en` istesin.
2. Çerez/storage anahtarını `bz_locale` yap. Geriye uyum: eski `crewledger_locale` değeri varsa bir kez oku, yeni anahtara yaz, eskisini sil.
3. `strings-registry.ts` ve `useRegistryStrings.ts`'yi sil (önce `grep` ile kullanılmadığını doğrula).
4. `LanguageSwitch`'teki filtreyi kaldır, doğrudan `LOCALE_OPTIONS`'ı kullan.
5. Eski ad kalıntılarını kaldır: `CREWLEDGER_APP_ICON` ve `'crewledger'` varyantını kullananları `APP_ICON`/`'default'`'a çevir, yorumlardan eski adı sil. `grep -rni "crewledger" src tests docs` sonucu boş olmalı.
6. Birim test: eski anahtardan yeni anahtara taşıma ve varsayılan dilin `tr` olması.

**Kabul kriteri.** typecheck geçiyor (TR/EN dışındaki dil anahtarları derleme hatasıyla yakalanıyor). Dil seçici TR/EN arasında geçiş yapıyor ve sayfa yenilenince seçim korunuyor. `crewledger` hiçbir yerde geçmiyor.

**Yapma.** Çeviri metinlerini değiştirme. Yeni dil ekleme. `src/lib/i18n/error-messages.ts` içeriğine dokunma (yalnızca tür gerekiyorsa).

**Çakışma.** CP-09 bu görevden sonra açılmalı.

---

## CP-09: Üst menü, alt bilgi ve `/profil` metinlerini TR/EN yap

**Issue başlığı:** `CP-09: HomeHeader, HomeFooter ve /profil metinlerini Türkçe/İngilizce yap`

**Ön koşul.** CP-08 birleştirildi.

**Amaç.** Dil seçici İngilizce'ye alınınca üst menü ("Profil", "Giriş yap", "Çıkış yap"), alt bilgi ("Sponsorlar" vb.) ve `/profil` başlığı ("Hesabım", "Profil", açıklama) Türkçe kalıyor.

**Dokunulacak dosyalar.** `src/components/home/HomeHeader.tsx`, `src/components/home/HomeFooter.tsx`, `src/app/profil/page.tsx` (gerekirse başlığı küçük bir istemci bileşenine ayır: `src/components/profile/ProfileHeading.tsx`).

**Yapılacaklar.**
1. Her bileşende `{ tr: {...}, en: {...} }` biçiminde bir metin nesnesi tanımla ve `useLocalizedStrings` ile seç. Örnek: `src/app/auth/confirmed/page.tsx`, `src/components/legal/CookieNotice.tsx`.
2. Sunucu bileşeninde hook kullanılamıyorsa yalnızca metin kısmını `'use client'` küçük bir bileşene ayır.
3. İngilizce metinler sade ve doğal olsun; marka adı her iki dilde `APP_NAME`.

**Kabul kriteri.** İngilizce seçiliyken bu üç yerde Türkçe kelime kalmıyor (ekran görüntüsü: masaüstü ve mobil, TR ve EN). typecheck, lint, test geçiyor.

**Yapma.** Yasal sayfaların (`/kvkk`, `/gizlilik`, `/kullanim-sartlari`, `/cerez`) metinlerine dokunma; onlar hukuki metin ve ayrıca ele alınıyor. Tasarımı değiştirme.

**Çakışma.** CP-02 de `src/app/profil/page.tsx` ve `HomeHeader.tsx`'e dokunur; ikisini aynı anda açma, CP-02 önce.

---

## CP-10: Paket adı, README ve kurulum dokümanı tutarlılığı

**Issue başlığı:** `CP-10: package.json adını düzelt, README ve kurulum dokümanını betiklerle eşitle`

**Amaç.** `package.json` adı hâlâ `event-management-system`. README ve `docs/kurulum.md`'deki komutlar ve ortam değişkenleri `package.json` ve `.env.example` ile tam uyuşmuyor olabilir.

**Dokunulacak dosyalar.** `package.json` (yalnızca `name`), `package-lock.json` (yalnızca `npm install --package-lock-only` ile gelen ad değişikliği), `README.md`, `docs/kurulum.md`.

**Yapılacaklar.**
1. `name`'i `bulusuruz` yap; lock dosyasını `npm install --package-lock-only` ile güncelle, başka bağımlılık değişikliği olmamalı.
2. README'de "Komutlar" bölümü: `package.json` `scripts` içindeki her betik ve ne yaptığı (tek satır).
3. `docs/kurulum.md`: `.env.example`'daki her değişkenin adı, zorunlu mu, nereden alınır (değer değil, açıklama). Kodda kullanılan ama `.env.example`'da olmayan bir `process.env.X` varsa PR açıklamasında listele, `.env.example`'a **ekleme**.
4. Node sürümü: CI Node 22 kullanıyor; dokümanda aynısı yazsın.

**Kabul kriteri.** `git diff package-lock.json` yalnızca `name` satırlarını gösteriyor. README'deki her komut `package.json`'da var.

**Yapma.** Gerçek URL, proje kimliği, e-posta adresi veya anahtar yazma. Bağımlılık sürümü değiştirme. Üniversite adı yazma.

---

## CP-11: Onay kodundaki `KU-` önekini kaldır

**Issue başlığı:** `CP-11: Onay kodu QR yolundan KU- önekini kaldır`

**Durum: Bekliyor.** QR check-in'in Supabase'e taşınması (QR-01) `main`'e girmeden açma; o iş `src/app/api/qr/route.ts`'e dokunuyor.

**Amaç.** `src/lib/qr/qr-service.ts` onay kodunu `/^KU-[A-Z0-9]{4}$/` ile doğruluyor. `KU-` önceki bir kuruma ait bir önek ve ürün adıyla ilgisi yok. 2026-12-07 itibarıyla repoda bu biçimde kod **üreten** bir yer yok; QR'lar `token` ile üretiliyor.

**Dokunulacak dosyalar.** `src/lib/qr/qr-service.ts`, `src/app/api/qr/route.ts`, ilgili testler (`tests/checkin/` veya `tests/unit/`), gerekirse `tests/security/route-matrix.ts` (yalnızca sona ekleme).

**Yapılacaklar.**
1. `grep -rn "isApprovalQrCode\|renderApprovalQrPng\|KU-" src supabase tests` ile güncel durumu çıkar.
2. Bu tür kodları üreten bir yer **yoksa**: onay kodu yolunu (`code=` parametresi, `isApprovalQrCode`, `renderApprovalQrPng`) tamamen kaldır; `GET /api/qr?code=...` artık 400 dönsün.
3. Üreten bir yer **varsa**: öneki `BZ-` yap ve geçiş için doğrulamada bir süre hem `KU-` hem `BZ-`'yi kabul et; PR açıklamasına "eski önek şu tarihten sonra kaldırılabilir" notu yaz.
4. Testler: geçerli token hâlâ PNG dönüyor; eski `code=KU-ABCD` isteği beklenen yanıtı veriyor.

**Kabul kriteri.** `grep -rn "KU-" src` boş (madde 3 seçildiyse yalnızca geçiş satırı). Check-in token ile QR üretimi değişmedi. Tüm testler geçiyor.

**Yapma.** `src/lib/checkin-token.ts`'i veya `CHECKIN_TOKEN_SECRET` mantığını değiştirme; bu sırrın asla değişmemesi gerekiyor. Veritabanında veri düzeltmesi yapma.

---

# Bölüm 2: Plandaki kalan işler (CP-12..CP-30)

Bu bölüm, projenin ana planında henüz yapılmamış işlerin Copilot'a verilebilir hâli. Her görev Bölüm 1'deki gibi kopyala-yapıştır bir issue metnidir. Görevlerin bir kısmı migration (SQL dosyası) içerir: **Copilot SQL'i yazar ve testini CI'da geçirir, canlı veritabanına Arjen uygular.** Bu görevlerde "Arjen yapacak" satırı vardır.

## Bu bölümün çalışma düzeni

Projede şimdiye kadar iş, bir koordinatör ve her görev için ayrı bir iş kolu ile yürüdü. Copilot'la da aynısı:

1. **Sıra.** Aşağıdaki aşama tablosuna uy. Bir aşamadaki görevler birbirine dokunmuyorsa aynı anda açılabilir (en fazla 4). "Bekliyor" yazan görevi, beklediği şey `main`'e girmeden açma.
2. **Bir issue = bir dal = bir PR.** Copilot PR'ı açınca CI yeşil olmalı. Kırmızıysa PR'a `@copilot CI kırmızı, düzelt` yaz.
3. **İnceleme.** PR'ı birleştirmeden önce PR açıklamasındaki "Arjen yapacak" ve "Sorular" bölümlerini oku. İstersen projede Claude'a "CP-xx PR'ını incele" yaz; Claude kodu, SQL'i ve güvenliği kontrol edip sana özet verir.
4. **Migration'lı PR.** Birleştirme sırası: önce PR'ı birleştir, hemen ardından SQL Editor'de dosyayı çalıştır (kod, migration yokken çökmeyecek şekilde yazılır). Tipleri (`src/types/database.ts`) Claude yeniden üretir.
5. **Durum.** Görev birleşince aşağıdaki tabloda Durum'u "✓" yap (ya da Claude'a söyle).

## Migration numaraları (değiştirme)

| Numara | Görev | Durum |
|---|---|---|
| 001–011, 014, 015 | önceki işler | canlıda ve `main`'de |
| 012, 013 | Arjen'in ayrı dalı (kayıt onayı, etkinlik görevli izinleri) | canlıda, `main`'de **yok**; bu numaraları kimse kullanmaz (bkz. A-2) |
| 016 | CP-22 KVKK-01 | boş |
| 017 | CP-23 PWA-01 | boş |
| 018 | CP-24 CERT-01 | boş |
| 019 | CP-25 PAYCARD-01 | boş |
| 020 | CP-26 ORG-01 | boş (her zaman en son birleşir) |
| 021 | CP-27 REP-01 | yalnızca gerekirse |

## Aşamalar ve özet

| Kod | Görev | Plan kodu | Migration | Boyut | Ön koşul |
|---|---|---|---|---|---|
| CP-12 | Ödemeler 1: katılımcılar, dekont incelemesi, muafiyet, iade | PAY-02 | yok | Büyük | **Bekliyor: A-1** |
| CP-13 | Ödemeler 2: elden ödeme ve kasa devri | PAY-02 | yok | Orta | CP-12 |
| CP-14 | Sponsorlar ve ekip Supabase'e | SPT-01 | yok | Orta | CP-07 birleşmiş olsun |
| CP-15 | Para ve kontenjan testleri (yetki, idempotency, eşzamanlılık) | TEST-02 | yok (yalnızca test) | Büyük | CP-13, CP-14 |
| CP-16 | Admin paneli, personel yönetimi, ayarlar | ADM-01 | yok | Büyük | CP-15, **A-2** |
| CP-17 | Görevli paneli ve kapıda okutma geri bildirimi | STF-01 | yok | Orta | CP-13 |
| CP-18 | Denetim kayıtları ve etkinlik raporları | AUD-01 | yok | Orta | CP-13 |
| CP-19 | Middleware hızlandırma, önbellek, hız sınırı | PERF-01 | yok | Orta | CP-01, CP-02, CP-13 |
| CP-20 | Öğrenci ödeme zaman çizelgesi ve kayıtlarım | STU-01 | yok | Orta | CP-13 |
| CP-21 | Yükleniyor/hata/404 ekranları ve erişilebilirlik | UX-01 | yok | Orta | CP-04, CP-07, CP-09 |
| CP-22 | KVKK: onay sürümü, otomatik saklama, veri indirme, hesap silme | KVKK-01 | **016** | Büyük | CP-12 |
| CP-23 | Çevrimdışı QR okutma (görevli uygulaması) | PWA-01 | **017** | Büyük | CP-17, CP-19 |
| CP-24 | Etkinlik sonrası anket ve PDF sertifika | CERT-01 | **018** | Büyük | CP-18, CP-22 |
| CP-25 | Kartla ödeme altyapısı (bayrakla **KAPALI**) | PAYCARD-01 | **019** | Büyük | CP-13, CP-16 |
| CP-26 | Çoklu organizatör (topluluklar) | ORG-01 | **020** | Çok büyük | CP-16, CP-18, CP-24, CP-25 |
| CP-27 | Otomatik organizatör ve sponsor raporları | REP-01 | 021 (gerekirse) | Orta | CP-24, CP-26 |
| CP-28 | Uçtan uca tarayıcı testleri (Playwright) | TEST-02 | yok | Büyük | CP-16, CP-17, CP-20 |
| CP-29 | Bellek depolarını ve ölü kodu sil, dokümanı güncelle | CLEAN-01 | yok | Orta | CP-12..CP-28 |
| CP-30 | Sınıflardaki kalan hex renkleri token'a çevir (2026-12-07'de ~410 yer) | UX-02 | yok | Orta | Her şey, **tek başına** |

Önerilen dalgalar (aynı satırdakiler birlikte açılabilir):

```
Şimdi    CP-14  (+ Bölüm 1'deki CP-01..CP-10)
A-1'den sonra   CP-12 → CP-13
Sonra    CP-15 | CP-17 | CP-18 | CP-20
Sonra    CP-16 (A-2'den sonra) | CP-19 | CP-21 | CP-22
Sonra    CP-23 | CP-24 | CP-25
Sonra    CP-26 (tek başına) → CP-27 | CP-28
En son   CP-29 → CP-30
```

---

## CP-12: Ödemeler 1: katılımcılar, dekont incelemesi, muafiyet, iade

**Issue başlığı:** `CP-12: Katılımcı listesi, dekont incelemesi, muafiyet ve iadeyi Supabase'e taşı`

**Durum: Bekliyor.** QR check-in (QR-01) ve dekont depolama (RCPT-01) `main`'e girmeden açma (Bölüm 3, A-1). `src/lib/payments/receipt-pipeline.ts` içinde `processReceiptUpload` ve `src/app/api/payments/claims/[id]/receipt/route.ts` var mı, kontrol et; yoksa dur.

**Amaç.** Ödeme verisi hâlâ bellekte (`src/lib/payments/payment-store.ts`); sunucu yeniden başlayınca kayboluyor. Ödemeler, dekontlar, muafiyet ve iade Supabase'de ve yalnızca veritabanı RPC'leriyle değişsin. Ekranlar aynı görünsün.

**Hazır olanlar (migration 008, canlıda).** Tablolar `payments`, `payment_claims`; görünüm `event_participants` (admin için); RPC'ler `event_participants_staff(p_event_id)` (görevli için kısıtlı alanlar), `submit_payment_claim`, `cancel_payment_claim(p_claim_id)`, `review_payment_claim(p_claim_id, p_approve, p_note, p_disclaimer_ack)`, `waive_payment(p_payment_id, p_note)`, `mark_payment_refunded`. İmzaları `supabase/migrations/008_payments.sql`'den oku, tahmin etme. Onay, ret ve muafiyet e-postasını veritabanı tetikleyicisi sıraya koyar.

**Dokunulacak dosyalar.**
- Yeni: `src/lib/data/payments.ts`, `tests/payments/**` (var olan ödeme testlerini güncelle, kapsamı düşürme)
- `src/app/api/payments/claims/route.ts`, `src/app/api/payments/participants/route.ts`
- `src/lib/payments/types.ts`, `src/lib/payments/fee-gate.ts` (kullanılmıyorsa sil)
- `src/components/events/FeePaymentModal.tsx` (yalnızca dekont yükleme ve durum kısmı)
- `src/components/admin/AdminPaymentReviews.tsx`, `AdminEventParticipantsList.tsx`, `AdminParticipantDetail.tsx`, `AdminParticipantsPanel.tsx`
- `src/app/admin/payments/**` (cash ve custody hariç), `src/app/admin/participants/**`
- `src/lib/demo/participants-ui.ts`, `src/lib/export/excel-csv.ts`
- `tests/security/route-matrix.ts` (yalnızca sona ekleme)

**Yapılacaklar.**
1. `types.ts`: `Participant` türü (`DemoParticipant` alanları, `isDemoStudent` hariç, `registrationId` ve `paymentId` eklenmiş). `PaymentClaim`'den `receiptDataUrl`'i çıkar, `receiptFileName` ve `receiptMime` ekle. Dekont, `GET /api/payments/claims/[id]/receipt` → `{ url }` ile açılır (görsel aynı sayfada, PDF yeni sekmede).
2. `GET /api/payments/participants?eventId=`: admin `event_participants` görünümünü okur; görevli `event_participants_staff` RPC'sini çağırır ve yalnızca `registrationNo, name, paymentStatus, paymentAmount, paidAmount, paymentMethod, attendance` alır; o etkinliğe atanmamış görevli 403. `&registrationNo=` tek satır döner (admin, atanmış görevli veya kaydın sahibi öğrenci).
3. `GET /api/payments/claims`: admin tüm talepleri (`eventId`, `awaiting=1` filtreleri) OCR eşleşme bayraklarıyla alır, `ocr.rawText` 500 karakterle kesilir. Öğrenci yalnızca kendi taleplerini `rawText` olmadan alır. `POST`: `requireRole(['student'])`, eski demo oturumuna `demoForbidden()`, sonra `processReceiptUpload`; yanıt biçimi bugünküyle aynı: `{ claim, participant, autoApproved: false }`. Bu rotanın `maxDuration` değeri 120 olsun (OCR uzun sürebilir). `PATCH`: `cancel` → `cancel_payment_claim`, `approve`/`reject` → `review_payment_claim`.
4. 4 MB'tan büyük PDF reddedilir (depo sınırı); mesaj net olsun ve `error-messages.ts`'te TR/EN bulunsun.
5. `AdminParticipantDetail`: "Öğrenci adına yükle" düğmesini kaldır; yerine "Ödemeyi elle onayla" (zorunlu not) koy. Bu, var olan inceleme veya muafiyet RPC'siyle not ve denetim kaydı bırakır; depolama politikasını genişletme. "Muaf tut" düğmesi (zorunlu not) `waive_payment` çağırır. `refund_status = 'pending'` ise "İade bekliyor" rozeti ve "İade edildi" eylemi (zorunlu not) `mark_payment_refunded` çağırır.
6. Ödeme yöntemi gösterimi `switch` ile yapılsın ve `default` dalı "Diğer" yazsın (ileride `card` değeri gelecek, arayüz çökmemeli). Kart seçeneği gösterme.
7. CSV dışa aktarma yeni satırlarla çalışsın; dekont verisi asla CSV'ye girmesin.
8. Onay/ret/muafiyet için uygulamadan e-posta gönderme veya "öğrenciye bildir" düğmesi ekleme.

**Kabul kriteri.**
- Testlerde (sahte `Db` ile; örnek `tests/checkin/fake-db.ts`, QR-01 ile gelir) öğrenci dekont yükler → admin eşleşme bayraklarını görür ve imzalı URL alır → onaylar; ret notu öğrenciye görünür ve yeniden yükleyebilir.
- Atanmamış görevli katılımcı satırı alamaz (403). Öğrenci başkasının kaydını göremez.
- `grep -rn "payment-store" src/app src/components` yalnızca CP-13'ün dosyalarını (cash, custody) gösterir.
- typecheck, lint, test, test:db, build geçiyor.

**Yapma.** OCR ve dekont doğrulamasına (`ocr.ts`, `receipt-pipeline.ts`), check-in'e, kayıt oluşturmaya dokunma. `payment-store.ts`'i silme (CP-29 siler). Ekran tasarımını değiştirme. Migration yazma.

**Arjen yapacak.** Yok (migration 008 canlıda). PR'da "manuel test: bir test etkinliğinde dekont yükle ve onayla" adımlarını yaz.

---

## CP-13: Ödemeler 2: elden ödeme ve kasa devri

**Issue başlığı:** `CP-13: Elden ödeme QR'ı ve kasa devrini Supabase'e taşı`

**Ön koşul.** CP-12 birleşti.

**Amaç.** Elden (nakit) ödeme QR'ı ve görevliden admine kasa devri hâlâ bellekte. Supabase RPC'lerine taşı; token'lar URL'den çıksın.

**Hazır olanlar (migration 008).** `cash_handoffs`, `custody_transfers`; RPC'ler `create_cash_handoff(p_registration_id, p_token_hash)`, `accept_cash_handoff(p_token_hash) returns jsonb`, `create_custody_transfer(p_event_id, p_amount, p_channel, p_note, p_token_hash)`, `complete_custody_transfer(p_token_hash)`, `event_custody_holdings(p_event_id)`. Token'lar veritabanında yalnızca özet (hash) olarak durur. QR-01'den: `generateOpaqueToken()` (`src/lib/checkin-token.ts`) → `{ token, tokenHash }`; `POST /api/qr` gövdede `{ value }` alıp PNG döner. Süresi dolan QR'ları ve devirleri bakım işi (AUTO-01) kendisi temizler.

**Dokunulacak dosyalar.**
- `src/lib/data/payments.ts` (CP-12'nin dosyasına ekleme)
- `src/app/api/payments/cash/route.ts`, `src/app/api/payments/custody/route.ts`
- `src/components/events/FeePaymentModal.tsx` (yalnızca elden ödeme kısmı ve yoklama)
- `src/components/admin/AdminCashAccept.tsx`, `AdminCustodyPanel.tsx`
- `src/app/admin/payments/cash/**`, `src/app/admin/payments/custody/**` (varsa), `src/app/staff/payments/**`
- `tests/payments/**`, `tests/security/route-matrix.ts` (sona ekleme)

**Yapılacaklar.**
1. `POST /api/payments/cash` `{ action: 'create' }` (kaydın sahibi öğrenci): `generateOpaqueToken()` → `create_cash_handoff` → `{ handoff: { token, eventId, registrationNo, amount, createdAt, expiresAt, consumedAt } }`. Ham token yalnızca bu yanıtta görünür.
2. `{ action: 'accept', token }` (görevli/admin): token'ı sunucuda özetle, `accept_cash_handoff` çağır.
3. `GET ?token=` sorgusunu kaldır; yerine `POST { action: 'lookup', token }`. Görevli/admin tam bilgi alır; sahibi öğrenci yalnızca `{ consumedAt, expiresAt, amount }`. `FeePaymentModal`'daki yoklamayı ve `AdminCashAccept`'i buna çevir.
4. Kasa devri: `create` → `create_custody_transfer` (yeni token), `complete` → `complete_custody_transfer`, liste = etkinliğin `custody_transfers` satırları + `event_custody_holdings`, `lookup` yine `POST` ile.
5. Bu bileşenlerdeki tüm QR görsellerini `POST /api/qr`'a çevir (token URL'de olmasın). Kalan süreyi arayüzde göster; süre dolunca temizleme düğmesi ekleme.

**Kabul kriteri.**
- Testler: öğrenci QR üretir → atanmış görevli kabul eder → ödeme `paid`, görevli `custodian`; ikinci kabul "Bu QR zaten kullanıldı"; 15 dakika sonra "QR süresi dolmuş" (sahte saatle).
- Görevli A devir başlatır → admin tamamlar → bakiye A'dan admine geçer.
- `grep -rn "token=" src/components src/app | grep -i "cash\|custody"` boş.
- `grep -rln "payment-store" src/app src/components` boş.

**Yapma.** Dekont akışı (CP-12), check-in, tasarım. Migration yazma. `CHECKIN_TOKEN_SECRET` mantığına dokunma.

**Arjen yapacak.** Vercel'de `CHECKIN_TOKEN_SECRET` ayarlı olmalı (32+ karakter, bir kez üretilir, asla değişmez). PR'da bunu hatırlat.

---

## CP-14: Sponsorlar ve ekip Supabase'e

**Issue başlığı:** `CP-14: Sponsorları ve ekip listesini Supabase'e taşı, ekip başvurularındaki demo yedeğini kaldır`

**Ön koşul.** CP-07 birleşti (aynı bileşenlere alt metin ekliyor).

**Amaç.** Sponsorlar (`src/lib/sponsors/sponsors-store.ts`) ve ekip listesi (`src/lib/team/members-store.ts`) bellekte. Ekip ilanları ve başvuruları zaten Supabase'de ama hata olunca sessizce bellek deposuna düşüyor ve ham veritabanı mesajı dönüyor.

**Hazır olanlar (migration 010, canlıda).** `sponsors(id, name, url, logo_url, blurb, about, sort_order, active, ...)` (`url` `^https?://` olmalı), `team_members(id, profile_id, name, handle, role_title, about, image_url, sort_order, active, ...)`. Anonim kullanıcı aktif satırları okur, admin yazar; denetim tetikleyicileri var. Depo kovası `public-assets` (herkes okur, admin yazar).

**Dokunulacak dosyalar.**
- Yeni: `src/lib/data/sponsors.ts`, `src/lib/data/team.ts`, `tests/sponsors-team/**`
- `src/app/api/sponsors/route.ts`, `src/app/api/admin/sponsors/route.ts`, `src/app/api/team/members/route.ts`, `src/app/api/admin/team/route.ts`, `src/app/api/admin/team/members/route.ts`
- `src/app/sponsorlar/page.tsx`, `src/app/ekip/**`, `src/app/admin/sponsors/page.tsx`, `src/app/admin/team/page.tsx`
- `src/components/sponsors/SponsorsShowcase.tsx`, `src/components/admin/AdminSponsorsPanel.tsx`, `AdminTeamWorkspace.tsx`, `AdminTeamRoster.tsx`, `TeamOpeningPanel.tsx` (kullanılmıyorsa sil), `src/lib/team.ts`
- `tests/security/route-matrix.ts` (sona ekleme)

**Yapılacaklar.**
1. API'ler bugünkü JSON biçimini korusun (`{ sponsors }`, `{ sponsor, sponsors }`); snake_case → camelCase eşlemesi veri katmanında.
2. Doğrulama: ad 1–120 karakter; `url` `http(s)://` (şema yoksa `https://` ekle; `data:`, `javascript:` ve diğerlerini reddet); `logoUrl` `https://`, `/` ile başlayan site yolu veya `public-assets` adresi; kısa metin ≤ 200, açıklama ≤ 2000. Hata mesajları TR/EN.
3. Silme = `active = false`; kalıcı silme yalnızca arayüzde ayrı onayla.
4. `AdminSponsorsPanel`: isteğe bağlı logo yükleme, `public-assets/sponsors/<uuid>.<ext>`, tarayıcı istemcisiyle (admin oturumu). 1 MB'tan büyük ve 1200 px'ten geniş görseli reddet. URL alanı da kalsın.
5. Ekip: `role` ↔ `role_title`, `image` ↔ `image_url`, `profileKey` ↔ `profile_id`. Atanabilir kişiler = kabul edilmiş başvuru sahipleri + `staff`/`admin` profilleri.
6. `/api/admin/team`: bellek yedeğini ve `team-store.ts` kullanımını kaldır; hata olursa `dataErrorResponse`. Başvurunun `motivation, experience, availability, skills` alanlarını döndür ve `AdminTeamWorkspace`'te açılır satırda göster. Yeni ilan açmak öncekini kapatır (önce kapat, sonra ekle).
7. Görseller düz `<img>` (genişlik, yükseklik, `alt` ile); `next/image` ve `remotePatterns` ekleme (Vercel Hobby görsel dönüştürme kotası).

**Kabul kriteri.** Admin'de eklenen sponsor ve ekip üyesi `/sponsorlar` ve `/ekip`'te görünür; pasifler gizli. `javascript:` ve `data:` adresleri Türkçe mesajla reddedilir. Başvuru kabul/ret veritabanında durum değiştirir. Veritabanı hatasında admin paneli demo veri değil hata mesajı gösterir. Testler geçer.

**Yapma.** Sayfa tasarımlarını değiştirme. `sponsors-store.ts` ve `members-store.ts`'i silme (CP-29). Migration yazma.

---

## CP-15: Para ve kontenjan testleri (yetki, idempotency, eşzamanlılık)

**Issue başlığı:** `CP-15: Yetki matrisi, idempotency, eşzamanlılık ve finans değişmezleri için testler`

**Ön koşul.** CP-13 ve CP-14 birleşti.

**Amaç.** Kullanıcıların birbirinin verisine erişemediğini, para ve koltukların tekrar veya eşzamanlı isteklerde çift sayılmadığını CI'da otomatik kanıtlamak. Bu görev yalnızca test yazar; uygulama kodunu ve migration'ları değiştirmez.

**Dokunulacak dosyalar.** Yeni: `tests/rls/**` (SQL), `tests/concurrency/**`, `supabase/tests/900_invariants.sql` (veya `tests/rls/` altında, `scripts/db-test.sh`'in çalıştırdığı yere uygun), `tests/security/route-matrix.ts` (sona ekleme), `package.json` (yalnızca `devDependencies`'e `pg` ve bir `test:concurrency` betiği), `package-lock.json`, `.github/workflows/ci.yml` (yalnızca yeni adım).

**Yapılacaklar.**
1. **Yetki matrisi:** `tests/security/route-matrix.ts`'e eksik her API rotası × yöntem × rol (`anon, student, otherStudent, staff, unassignedStaff, admin`) satırını ekle; beklenen 401/403/404/200.
2. **RLS (SQL):** `public` şemasındaki her tablo ve `receipts` kovası için rol başına select/insert/update/delete beklentisi. Beklentiler tek bir tablodan üretilsin; yeni tablo eklenince test, biri satır ekleyene kadar kırılsın. "anon yalnızca izinli fonksiyonları çalıştırabilir" kontrolü.
3. **Idempotency:** her para RPC'sini aynı girdiyle iki kez çağır; durum bir kez değişsin, ikinci çağrı belgelenmiş hatayı versin (`supabase/README.md`'deki kodlar). Çift gönderilen kayıt tek satır üretsin.
4. **Eşzamanlılık** (birden fazla `pg` bağlantısıyla Node betiği, CI'daki Postgres'e karşı): kapasitesi 5 olan etkinliğe 20 paralel kayıt → tam 5 başarılı; aynı nakit token'ını iki görevli aynı anda kabul eder → biri başarılı; aynı talebi iki admin inceler → biri başarılı; bir geçiş kartının paralel okutulması → kart başına bir okutma.
5. **Finans değişmezleri (SQL):** `amount_paid <= amount_due`; ücretli etkinlikte iptal edilmemiş her kaydın tam bir ödeme satırı var; `paid` ödemenin bir sorumlusu var; ödeme başına en fazla bir açık talep.
6. **Zaman testleri:** `app.clock` ile ödeme süresi dolunca yer açılması, son kayıt tarihinde kapanma, biten etkinliğin `completed` olması, e-posta bütçesinin aşılmaması (`supabase/tests/014_automation.sql`'de olmayanları ekle).
7. Farklı biçimde öğrenci numaraları (`2021-0184`, `A12345`, `123`) kayıt olabilsin; büyük/küçük harf farkıyla aynı numara reddedilsin.

**Kabul kriteri.** Tüm yeni testler CI'da yeşil, toplam CI süresi 15 dakikanın altında. PR'da iki "bozma denemesi"ni anlat (yerelde bir RLS politikasını veya satır kilidini kaldırınca hangi testin kırıldığı).

**Yapma.** Uygulama kodunu veya migration'ı değiştirme. Bir hata bulursan testi `it.fails`/`todo` ile bırak, PR'da "Diğer görevlere notlar" altında dosya ve satırıyla yaz. Testlerde Resend çağırma.

---

## CP-16: Admin paneli, personel yönetimi, ayarlar

**Issue başlığı:** `CP-16: Admin ana paneli, personel ve etkinlik görevlisi yönetimi, gerçek ayarlar sayfası`

**Durum: Bekliyor.** CP-15 birleşti **ve** Bölüm 3'teki A-2 kararı verildi (canlıdaki 013 etkinlik görevli izinlerini değiştiriyor olabilir).

**Amaç.** `/admin` doğrudan `/admin/events`'e gidiyor; rol değişikliği yalnızca SQL ile yapılıyor; `/admin/settings` sabit demo içerik gösteriyor.

**Hazır olanlar.** RPC `admin_set_user_role(p_user_id, p_role, p_is_active)` (admin kendini düşüremez, denetlenir); tablo `event_staff_assignments` (admin RLS ile yazar); `automation_runs` (bakım işinin son çalışmaları); `ops_usage()` yalnızca service role ile çağrılır (sunucuda `createAdminClient`, bu görevde yalnızca bu çağrı için izinli).

**Dokunulacak dosyalar.**
- `src/app/admin/page.tsx`, `src/components/admin/AdminDashboard.tsx` (yeniden yaz)
- Yeni: `src/app/admin/staff/page.tsx`, `src/components/admin/AdminStaffManager.tsx`, `src/components/admin/EventStaffAssignments.tsx`, `src/app/api/admin/users/route.ts`, `src/app/api/admin/events/[id]/staff/route.ts`, `src/lib/data/admin-users.ts`, `src/lib/data/dashboard.ts`, `tests/admin/**`
- `src/app/admin/settings/page.tsx`, yeni `src/components/admin/AdminSettings.tsx`
- `src/config/panel-nav.ts`
- `src/components/admin/AdminEventForm.tsx`, `AdminEventWorkspace.tsx`
- `tests/security/route-matrix.ts` (sona ekleme)

**Yapılacaklar.**
1. `/admin` ana panel: yaklaşan etkinlikler (kayıtlı/kapasite), incelemeyi bekleyen dekontlar (bağlantılı), ödenmemiş sayısı, bugün giriş yapan, görevli başına kasadaki para. "Senin yapman gereken" kutusu yalnızca sistemin kendi çözemediği şeyleri gösterir (dekont bekliyor, başarısız e-posta). Toplu sorgular, satır satır döngü yok.
2. `/admin/staff`: ad/e-posta/öğrenci numarasıyla ara; rol (student/staff/admin) ve aktiflik `admin_set_user_role` ile; admin'e yükseltmede onay penceresi. Kullanıcı oluşturma yok.
3. Etkinlik görevlisi atama: `AdminEventWorkspace`'te bir bölüm; `GET|POST|DELETE /api/admin/events/[id]/staff`.
4. Ayarlar (salt okunur kartlar): demo modu, Supabase ayarlı mı, check-in sırrı ayarlı mı, izinli e-posta alan adları (`ALLOWED_EMAIL_DOMAINS` içeriği neyse), her zamanlanmış işin son çalışması ve sonucu (`automation_runs`), e-posta kuyruğu sayıları (bekleyen, bugün giden, atlanan, başarısız), günlük e-posta bütçesi kullanımı, veritabanı ve dosya alanı/ücretsiz sınır, "Kart ödemesi: Kapalı". Sırların değerini asla gösterme, yalnızca "ayarlı / ayarlı değil". `DemoPanel` kullanımını kaldır.
5. Menü: `Panel` (`/admin`), `Personel` (`/admin/staff`), `Raporlar` (`/admin/reports`) ekle; diğer sıra aynı.
6. Etkinlik formu: bölümlere ayır (Temel bilgiler, Program, Ücret ve ödeme, Geçiş kartları), bölüm başına doğrulama mesajı, kaydedilmemiş değişiklik uyarısı. Alanlar ve gönderilen veri aynı kalsın (önce/sonra yükü karşılaştıran test).

**Kabul kriteri.** Öğrenciyi görevliye yükseltip A etkinliğine atamak, onun yalnızca A'yı okutabilmesini sağlar (testle). Admin kendini düşüremez (mesaj görünür). Etkinlik formu aynı yükü gönderir. Testler geçer.

**Yapma.** Etkinlik API rotaları, rapor/denetim sayfaları (CP-18), görevli sayfaları (CP-17), genel panel tasarımı. Migration yazma.

---

## CP-17: Görevli paneli ve kapıda okutma geri bildirimi

**Issue başlığı:** `CP-17: Görevli ana sayfası, etkinlik çalışma alanı, kasamdaki para ve okutma geri bildirimi`

**Ön koşul.** CP-13 birleşti.

**Amaç.** `/staff` sabit demo etkinlikleri gösteriyor (`DemoPanel`, `DEMO_EVENTS`). Görevli yalnızca kendisine atanmış etkinlikleri, elindeki nakdi ve net okutma sonucunu görsün.

**Dokunulacak dosyalar.** `src/app/staff/page.tsx`, `src/app/staff/events/[id]/page.tsx`, `src/components/staff/StaffEventWorkspace.tsx`; yeni `src/components/staff/StaffHome.tsx`, `src/components/staff/StaffCashSummary.tsx`, `src/components/checkin/ScanResultPanel.tsx`, `src/app/api/staff/cash/route.ts`, `src/lib/data/staff.ts`, `tests/staff/**`; `src/components/checkin/StaffCheckInClient.tsx`; `tests/security/route-matrix.ts` (sona ekleme).

**Yapılacaklar.**
1. Ana sayfa: atanmış her etkinlik için kart (başlık, tarih, yer, kayıtlı, bugün okutulan), `GET /api/check-in/events` + sayılar. Boşsa: "Henüz sana atanmış etkinlik yok. Yöneticine başvur."
2. Etkinlik çalışma alanı: gerçek veri (URL'de UUID veya slug), okutma, nakit kabul ve kasa devrine bağlantılar; aranabilir katılımcı listesi (`GET /api/payments/participants?eventId=`).
3. `GET /api/staff/cash` (görevli, admin): etkinlik başına elindeki nakit tutar ve adet (`payments`: `custodian_id = ben`, `status = 'paid'`, yöntem nakit) ve seni içeren bekleyen/tamamlanmış devirler. Ana sayfada ve çalışma alanında, devir başlatma düğmesiyle.
4. Okutma sonucu `ScanResultPanel` bileşeninde ve yalnızca `{ status, name, registrationNo, message }` alır (CP-23 çevrimdışı yol bunu yeniden kullanacak). Büyük yeşil/sarı/kırmızı panel, başarıda kısa titreşim (`navigator.vibrate` varsa), hatada farklı desen, "bugün okutulan" sayacı, 1,5 sn sonra kameranın kendiliğinden devam etmesi. Mevcut metinler aynı.

**Kabul kriteri.** Bir etkinliğe atanmış görevli `/staff`'ta yalnızca onu görür; atanmamış boş durumu görür. İki nakit kabulünden sonra "Kasamdaki para" doğru toplamı, devir tamamlanınca sıfırı gösterir. Görevli dosyalarında `DEMO_EVENTS` veya `DemoPanel` importu kalmaz.

**Yapma.** `AdminCashAccept`, `AdminCustodyPanel` (import edebilirsin, düzenleme), check-in API'si, menü ayarı, tasarım.

---

## CP-18: Denetim kayıtları ve etkinlik raporları

**Issue başlığı:** `CP-18: Gerçek denetim kaydı sayfası ve etkinlik raporları (CSV ile)`

**Ön koşul.** CP-13 birleşti.

**Amaç.** `/admin/audit-logs` ve `/admin/reports` demo veri gösteriyor. Denetim kayıtlarını veritabanı zaten yazıyor (`audit_logs`, `log_audit`).

**Dokunulacak dosyalar.** `src/app/admin/audit-logs/page.tsx`, `src/app/admin/reports/page.tsx`; yeni `src/app/api/admin/audit-logs/route.ts`, `src/app/api/admin/reports/route.ts`, `src/app/api/admin/reports/export/route.ts`, `src/lib/data/audit.ts`, `src/lib/data/reports.ts`, `src/components/admin/AuditLogTable.tsx`, `src/components/admin/ReportsPanel.tsx`, `tests/audit-reports/**`, `tests/security/route-matrix.ts` (sona ekleme).

**Yapılacaklar.**
1. Denetim: en yeni üstte, sayfa başına 50 (`created_at, id` imleci), eylem önekine (`event.`, `registration.`, `checkin.`, `payment.`, `cash.`, `custody.`, `sponsor.`, `team`, `profile.`), kişiye, hedef kimliğe ve tarih aralığına göre süzme. Eylemin Türkçe etiketi `audit.ts`'teki tablodan (bilinmeyen eylem ham hâliyle). Meta veride anahtar adı `token`, `path`, `hash` içeren alanları gizle.
2. Raporlar: etkinlik seç; kayıtlı/kapasite, ödenen, bekleyen, talep edilen, muaf, iade bekleyen, iade edilen, net tahsilat, kart ve gün başına giriş, gelmeyenler; kasa tablosu; katılımcı tablosu. Katılımcı ve ödeme CSV'si (yalnızca admin).
3. Her rapor sayısı `src/lib/data/reports.ts`'te RPC/görünüm sonuçları üzerinde **saf fonksiyon** olsun (CP-27 yeniden kullanacak).
4. Bölüm veya sınıf bazlı toplamlarda 5'ten küçük grupları "<5" göster (KVKK).
5. Tüm rotalar `requireRole(['admin'])` ve `Cache-Control: no-store`. Sorgular toplu SQL.
6. Elle silme düğmesi ekleme; saklama süresi otomatik (CP-22).

**Kabul kriteri.** Dekont onayı, okutma ve sponsor düzenlemesi doğru kişiyle denetim kaydında görünür. Rapor sayıları doğrudan SQL sayımlarıyla eşleşir (karşılaştırdığın SQL'i PR'a yaz). Görevli ve öğrenci her yeni rotada 403 alır.

**Yapma.** Migration (indeks gerekirse PR'da iste), `panel-nav.ts`, diğer admin sayfaları.

---

## CP-19: Middleware hızlandırma, önbellek, hız sınırı

**Issue başlığı:** `CP-19: Middleware'i tek auth çağrısına indir, herkese açık verileri kısa önbelleğe al, hassas rotalara hız sınırı`

**Ön koşul.** CP-01, CP-02 ve CP-13 birleşti (aynı dosyaların başlık satırlarına dokunuyor).

**Amaç.** Middleware her istekte (ana sayfa dahil) iki `getUser()` ve bir `profiles` sorgusu yapıyor. Herkese açık JSON uçları hiç önbelleğe alınmıyor. Supabase ücretsiz trafik kotasını ve Vercel çağrılarını korumak gerekiyor.

**Dokunulacak dosyalar.** `src/middleware.ts`, `src/utils/supabase/middleware.ts`, `src/lib/bot/rate-limit.ts` (yalnızca yeni kurallar eklemek için `RATE_RULES`), yeni `tests/perf/**`; şu rotalarda yalnızca başlık satırları ve en üstte tek bir hız sınırı çağrısı: `src/app/api/events/route.ts`, `src/app/api/sponsors/route.ts`, `src/app/api/team/members/route.ts`, `src/app/api/payments/claims/route.ts` (POST), `src/app/api/check-in/route.ts`, `src/app/api/payments/cash/route.ts`, `src/app/api/payments/custody/route.ts`, `src/app/api/demo/login/route.ts`; `src/lib/payments/receipt-pipeline.ts` (yalnızca OCR eşzamanlılık kilidi); `public/sw.js`.

**Yapılacaklar.**
1. Middleware: herkese açık yollar için rol sorgusundan **önce** dön, oturum çerezini yine bir kez yenile. Korumalı yollarda tek `getUser()` sonucunu yeniden kullan (`updateSession` `{ response, user, supabase }` dönsün). Her yönlendirme kuralı aynı kalsın; rol × yol → beklenen yönlendirme tablosuyla test yaz.
2. Önbellek: `GET /api/events` oturum çerezi yoksa `public, s-maxage=30, stale-while-revalidate=60`, varsa `no-store`. Sponsorlar ve ekip `s-maxage=300`.
3. Hız sınırı: yeni paket veya Upstash **ekleme**; BOT-01'in Postgres sayacını (`src/lib/bot/rate-limit.ts`, fail-open) kullan. Kurallar: dekont yükleme kullanıcı başına 10 dakikada 5; okutma dakikada 120; nakit/devir dakikada 30; demo giriş IP başına saatte 20. Aşılınca 429, `Retry-After` ve `error-messages.ts`'ten TR/EN mesaj.
4. OCR: örnek başına aynı anda en fazla 2; fazlası 10 sn bekler, sonra 503 ve "biraz sonra tekrar dene".
5. `public/sw.js`: gezinme HTML'ini önbelleğe almayı bırak (paylaşılan telefonda başkasının sayfası görünebilir); yalnızca çevrimdışı yedek sayfa ve statik dosyalar kalsın; `CACHE_NAME`'i `bz-v1` yap (eski önbellek silinir). Çevrimdışı özellik ekleme (CP-23'ün işi). `src/lib/legal/content.ts` çerez listesindeki önbellek adını da `bz-v1` yap (yalnızca o satır).

**Kabul kriteri.** `/` isteği tek auth çağrısı ve sıfır `profiles` sorgusu yapar (testte sayılır). Yönlendirme tablosu geçer. Altıncı dekont yüklemesi 429 döner (sahte sayaçla). Çerezsiz `GET /api/events` önbellek başlığını taşır.

**Yapma.** Rotaların iş mantığı, yanıt gövdeleri, auth kuralları. Migration.

---

## CP-20: Öğrenci ödeme zaman çizelgesi ve kayıtlarım

**Issue başlığı:** `CP-20: Öğrenci için ödeme durumu çizelgesi, kayıtlarım gruplaması ve etkinlik süzgeçleri`

**Ön koşul.** CP-13 birleşti.

**Amaç.** Öğrenci ödemesinin nerede olduğunu ve sıradaki adımı tek bakışta görsün.

**Dokunulacak dosyalar.** `src/components/registrations/MyRegistrationsClient.tsx`, `src/components/events/FeePaymentModal.tsx` (yalnızca çizelgeyi göstermek için), `RegisteredEventExtras.tsx`, `StudentEventDetail.tsx`, `EventsDiscover.tsx`, `EventCard.tsx`; yeni `src/components/events/PaymentStatusTimeline.tsx`, `src/components/ui/ConfirmDialog.tsx`, `tests/student/**`.

**Yapılacaklar.**
1. `PaymentStatusTimeline`: "Kayıt alındı → Ödeme bekleniyor → Dekont incelemede → Onaylandı" (ya da `paymentNote` nedeniyle "Reddedildi" ve "Yeniden yükle" düğmesi, ya da "Muaf"). Ödeme son tarihini göster. Etkinlik sayfasında (kayıtlıyken) ve `/kayitlarim`'daki her satırda. Öğrenci kendi dekontunu açabilsin.
2. `/kayitlarim`: "Yaklaşan" ve "Geçmiş/İptal" grupları; eylemler (QR, öde, iptal) yalnızca bayraklar izin verirse. Bekleme listesindeyse sırasını göster (`MyWaitlistSection` var, yeniden kullan).
3. Keşfet: "Kayda açık" ve "Kayıtlı olduklarım" süzgeçleri; `seatsLeft === 0` ise "Kontenjan doldu" rozeti.
4. Takvim için CAL-01'in `AddToCalendar` ve `ShareEvent` bileşenlerini kayıt kartlarında kullan; yeni `.ics` rotası **yazma**.
5. Kayıt iptalinden önce erişilebilir onay penceresi (`window.confirm` değil).
6. "E-posta tercihleri" sayfasına (`/eposta-tercihleri`) bağlantı.

**Kabul kriteri.** Reddedilen dekontta admin notu görünür ve iki tıkla yeniden yüklenir. 375 px genişlikte `/kayitlarim` ve etkinlik sayfası önce/sonra ekran görüntüsü PR'da. Testler geçer.

**Yapma.** Ödeme ve kayıt API'leri, marka görünümü.

---

## CP-21: Yükleniyor/hata/404 ekranları ve erişilebilirlik

**Issue başlığı:** `CP-21: Markalı yükleniyor, hata ve 404 ekranları; metin seçimi; erişilebilirlik`

**Ön koşul.** CP-04, CP-07, CP-09 birleşti (aynı dosyalar).

**Amaç.** `loading.tsx`, `error.tsx`, `not-found.tsx` yok. `ContentProtection` ve `globals.css` metin seçimini ve sağ tıkı kapatıyor; öğrenci kayıt numarasını veya IBAN'ı kopyalayamıyor.

**Dokunulacak dosyalar.** Yeni `src/app/loading.tsx`, `src/app/error.tsx`, `src/app/not-found.tsx`, `src/app/admin/loading.tsx`, `src/app/admin/error.tsx`, `src/app/staff/loading.tsx`, `src/app/staff/error.tsx`, `src/components/ui/EmptyState.tsx`, `Skeleton.tsx`, `ErrorPanel.tsx`; `src/components/ContentProtection.tsx`, `src/app/globals.css`, `src/app/layout.tsx`, `src/components/dashboard/PanelChrome.tsx`, `AppTopBar.tsx`, `src/components/home/HomeHeader.tsx`, `HomeFooter.tsx`.

**Yapılacaklar.**
1. Kart düzenine uyan iskelet yükleme ekranları; hata sınırı: "Bir şeyler ters gitti", tekrar dene düğmesi, ana sayfa bağlantısı, yığın izi yok; 404: "Sayfa bulunamadı", `/` ve `/etkinlikler` bağlantıları. TR/EN, marka renkleri. `src/app/global-error.tsx` zaten var (Sentry'ye raporluyor): Sentry çağrısını koru.
2. `EmptyState` ve `Skeleton` bileşenleri (diğer görevler sonra kullanır).
3. Global sağ tık engelini ve metindeki `user-select: none`'ı kaldır; `.allow-select` sınıfı zararsız kalsın.
4. Görünür odak halkaları, ana içeriğe atla bağlantısı, `<html lang>` dil seçimine göre, `header/nav/main/footer` işaretleri, metin/arka plan kontrastı ≥ 4.5:1 (yalnızca başarısız tonları düzelt ve listele).
5. Yerelde axe ile (`package.json`'a ekleme) `/`, `/etkinlikler`, `/login`, `/kayitlarim`, `/admin/events`, `/staff` tara; kendi dosyalarındaki ciddi sorunları düzelt, diğerlerini PR'da listele.

**Kabul kriteri.** Sunucu bileşeninde hata markalı ekranı gösterir; bilinmeyen adres 404. Etkinlik ve kayıt sayfalarında metin seçilip kopyalanabilir. axe özeti PR'da, kendi dosyalarında ciddi/kritik sorun yok.

**Yapma.** Sayfa düzenleri ve renkler (kontrast düzeltmesi hariç), diğer görevlerin dosyaları.

---

## CP-22: KVKK: onay sürümü, otomatik saklama, veri indirme, hesap silme

**Issue başlığı:** `CP-22: KVKK onay sürümleri, otomatik saklama süreleri, verilerimi indir ve hesabımı sil (migration 016)`

**Ön koşul.** CP-12 birleşti (dekont dosyaları Supabase'de).

**Durum.** Yasal metinler ve sayfalar (`/kvkk`, `/gizlilik`, `/kullanim-sartlari`, `/cerez`, `src/lib/legal/content.ts`) zaten var; bu görev onları yeniden yazmaz.

**Amaç.** Elle iş gerektirmeden KVKK'ya uymak: hangi metin sürümünün kabul edildiğinin kaydı, süresi dolan kişisel verinin kendiliğinden silinmesi, kendi verini indirme ve hesabını silme.

**Dokunulacak dosyalar.**
- Yeni: `supabase/migrations/016_privacy.sql`, `supabase/rollback/016_down.sql`, `supabase/tests/016_privacy.sql`
- Yeni: `src/app/profil/verilerim/page.tsx`, `src/app/api/profile/export/route.ts`, `src/app/api/profile/delete/route.ts`, `src/lib/privacy/*.ts`, `tests/privacy/**`, `docs/kvkk.md`
- Yeni e-posta şablonları `src/emails/account-deletion-scheduled.tsx`, `src/emails/account-deleted.tsx` ve `src/lib/email/registry.tsx` satırları
- `src/app/api/cron/maintenance/route.ts`: yalnızca `run()`'dan sonra tek bir `processPrivacyQueue()` çağrısı
- `src/lib/legal/content.ts` ve `src/components/legal/*`: yalnızca yeni sürüm kabul bandı için gereken kısım
- `tests/security/route-matrix.ts` (sona ekleme)

**Yapılacaklar.**
1. Migration 016'nın en başına canlıda elle yapılmış düzeltmeyi kalıcı hâle getir: `alter function public.set_updated_at() set search_path = public;`
2. `privacy_documents (kind, version, published_at, content_hash)` ve `privacy_consents (profile_id, kind, version, accepted_at)`. Metin önemli ölçüde değişince giriş yapmış kullanıcı bir kez okuyup kabul edeceği bir bant görür. Çerez bandı yok (yalnızca zorunlu çerezler).
3. Saklama süreleri `app_settings`'te (varsayılanlar): dekont dosyası etkinlik bitişinden 180 gün; okutma ve nakit token kayıtları 1 yıl; `notification_outbox` 90 gün; `audit_logs` 2 yıl; onaylanmamış kayıt 7 gün; 3 yıl hareketsiz hesap bir kez uyarılır, 30 gün sonra anonimleştirilir; ödeme kayıtları 5 yıl sonra kişiden ayrılır (tutar, tarih, yöntem, etkinlik kalır).
4. `privacy_retention() returns jsonb` → `automation_hooks`'a kaydet. Supabase, `storage.objects`'ten doğrudan silmeye izin vermez: silinecek dosya yollarını bir kuyruk tablosuna yaz; `processPrivacyQueue()` (service role, cron rotasında) Storage API ile siler ve kuyruğu işaretler. Sayılar `automation_runs` özetine girsin.
5. `GET /api/profile/export` (yalnızca kendi verisi, günde 3 kez): profil, kayıtlar, ödemeler, talepler JSON; iç token'lar ve başkalarının verisi yok; kendi dekontları için 10 dakikalık imzalı URL'ler.
6. `POST /api/profile/delete` (şifre yeniden girilerek): silmeyi 7 gün sonraya planlar (`profiles.deletion_requested_at`), iptal bağlantılı `account_deletion_scheduled` e-postası. Ödenmemiş ücret veya bitmemiş etkinlik kaydı varken net mesajla engellenir. 7 gün sonra kanca: gelecekteki kayıtları iptal eder, dekontları kuyruğa koyar, profili anonimleştirir ("Silinmiş kullanıcı", iletişim alanları ve öğrenci numarası boş), `account_deleted` e-postasını eski adrese sıraya koyar; `auth.users` satırını `processPrivacyQueue()` Admin API ile siler.
7. Yeni bildirim türleri `insert into notification_kinds ... on conflict do nothing`.
8. `docs/kvkk.md`: süreler tablosu, başlığında "Arjen onaylayacak".

**Kabul kriteri.** `app.clock` ile zaman testleri her saklama kuralını ve 7 günlük bekleme süresini kanıtlar. Silinen kişi admin listelerinde ve raporlarda adıyla görünmez, toplamlar değişmez. Dışa aktarma yalnızca isteyenin verisini içerir. Migration uygulanmamışken `/profil/verilerim` "yakında" der, çökmez.

**Yapma.** Ödeme kuralları, e-posta gönderim hattı, diğer şablonlar, yasal metinlerin içeriği.

**Arjen yapacak.** SQL Editor'de 016 (bölüm 5'teki biçimde PR'da). Saklama sürelerini onayla. Yasal metinler bir hukukçuya gösterilmeden "Taslak" kalır.

---

## CP-23: Çevrimdışı QR okutma (görevli uygulaması)

**Issue başlığı:** `CP-23: Bağlantı koptuğunda kapıda okutmaya devam et, geri gelince eşitle (migration 017)`

**Ön koşul.** CP-17 ve CP-19 birleşti.

**Amaç.** Kapıda internet giderse görevli okutmaya devam etsin; okutmalar bağlantı gelince otomatik yüklensin, çift okutmaları sunucu çözsün.

**Dokunulacak dosyalar.** Yeni `supabase/migrations/017_offline_checkin.sql`, `supabase/rollback/017_down.sql`, `supabase/tests/017_offline_checkin.sql`, `src/app/api/check-in/events/[id]/offline-pack/route.ts`, `src/app/api/check-in/batch/route.ts`, `src/lib/offline/*.ts`, `tests/offline/**`; `public/sw.js`, `src/lib/pwa-manifest.ts`; `src/components/checkin/StaffCheckInClient.tsx` (yalnızca çevrimdışı göstergesi, yerel doğrulama yolu ve kuyruk sayısı); `tests/security/route-matrix.ts` (sona ekleme).

**Yapılacaklar.**
1. Çevrimdışı paket (atanmış görevli veya admin): her geçerli kayıt için yalnızca `tokenHash`, `registrationNo`, ad ve soyadın baş harfi, `feeCleared`, geçilmiş kart kimlikleri; etkinliğin kartları. E-posta, telefon, öğrenci numarası yok. Sunucu HMAC'iyle imzalı, son geçerlilik etkinlik bitişi + 12 saat. Çevrimiçiyken 5 dakikada bir yenilenir.
2. IndexedDB'de, yalnızca bellekte ve `sessionStorage`'da tutulan oturum başı rastgele değerden türetilen anahtarla şifreli; çıkışta ve süre dolunca silinir.
3. Çevrimdışı okutma: token'ı sunucuyla aynı yolla yerelde özetle, kart sırasını ve ücreti kontrol et, sonucu "Çevrimdışı" rozetiyle `ScanResultPanel`'de göster, `{ clientScanId, tokenHash, cardId, scannedAt, deviceId }` kuyruğa ekle.
4. Eşitleme: `POST /api/check-in/batch` (çağrı başına en fazla 200) → `record_checkin_batch(jsonb)`: `clientScanId`'de idempotent (`checkin_scans`'e benzersiz sütun), cihazlar arası çiftte ilk okutma kazanır, öğe başına sonuç. Arayüz "Bu kişi başka bir cihazda okutulmuş" der. Background Sync yoksa `online` olayında ve 30 sn'de bir tekrar dene.
5. Service worker önbellek adı `bz-v2`; görevli okutma kabuğunu ve tarayıcı dosyalarını önceden önbelleğe al; diğer `/api/` ve özel sayfalar ağdan.
6. Manifest adı `APP_NAME`'den; "Kapıda okut" kısayolu.

**Kabul kriteri.** Testte ağ kapalıyken üç geçiş okutulur (biri çift, biri ödenmemiş), ağ açılınca sunucu durumu eşleşir; iki cihazın aynı geçişi okutması bir giriş ve bir çakışma üretir. Çevrimiçi okutma davranışı değişmez.

**Yapma.** Token biçimi, öğrenci sayfaları, `CHECKIN_TOKEN_SECRET` mantığı.

**Arjen yapacak.** SQL Editor'de 017. Yeni sır gerekiyorsa (paket imzası için) Vercel'e ekle; PR adını ve nasıl üretileceğini yazar.

---

## CP-24: Etkinlik sonrası anket ve PDF sertifika

**Issue başlığı:** `CP-24: Etkinlik bitince otomatik anket e-postası ve doğrulanabilir PDF sertifika (migration 018)`

**Ön koşul.** CP-18 ve CP-22 birleşti.

**Amaç.** Etkinlik bitince katılanlar tek bir e-posta alır: kısa anket; yanıtlayınca (veya organizatör öyle seçtiyse hemen) herkesin çevrimiçi doğrulayabileceği PDF sertifika. Admin için tek iş soruları istenirse düzenlemek.

**Dokunulacak dosyalar.** Yeni `supabase/migrations/018_surveys_certificates.sql`, `supabase/rollback/018_down.sql`, `supabase/tests/018_surveys_certificates.sql`, `src/app/etkinlikler/[id]/anket/page.tsx`, `src/app/api/surveys/[eventId]/route.ts`, `src/app/api/certificates/[registrationId]/route.ts`, `src/app/sertifika/[code]/page.tsx`, `src/app/admin/events/[id]/anket/page.tsx`, `src/lib/certificates/*.ts`, `src/lib/data/surveys.ts`, `tests/certificates/**`, şablonlar `src/emails/survey-request.tsx`, `src/emails/certificate-ready.tsx` (+ `registry.tsx` satırları); `package.json`/`package-lock.json` yalnızca `pdf-lib` ve `@pdf-lib/fontkit`; Türkçe karakter destekli açık lisanslı bir yazı tipi dosyası `src/lib/certificates/fonts/` (lisans dosyasıyla); `tests/security/route-matrix.ts` (sona ekleme).

**Yapılacaklar.**
1. Tablolar: `event_surveys (event_id pk, questions jsonb, certificate_enabled default true, certificate_requires_survey default true, closes_after_days default 14)` varsayılan sorularla (genel 1–5, organizasyon 1–5, "yine gelir misin" evet/hayır, en fazla 1000 karakter serbest metin); `survey_responses (registration_id pk, answers jsonb, submitted_at)`; `certificates (registration_id pk, code unique, issued_at, revoked_at)`.
2. Kanca: etkinlik `completed` olduktan 2 saat sonra her katılana (girişi olan) bir `survey_request` (kayıt başına tek). Hatırlatma yok. Anket `closes_after_days` sonra kapanır.
3. Anketi gönderen (kendi kaydı, katılmış, bir kez) sertifika alır; kişi sayfadaysa indirme düğmesi gösterilir ve `certificate_ready` e-postası atlanır (gereksiz e-posta yok, günlük bütçe 70).
4. PDF: A4 yatay, Buluşuruz görünümü, ad, etkinlik, tarih(ler), organizatör, sertifika kodu, doğrulama adresi ve QR. İstek anında üretilir, saklanmaz.
5. `/sertifika/[code]`: ad, etkinlik, tarih veya bilinmeyen/iptal kod için "Geçersiz"; başka veri yok; hız sınırlı.
6. Admin anket sayfası: etkinlik bitmeden soruları düzenle, toplu sonuçlar (ortalama, sayılar, isimsiz serbest metin), sertifika iptali.
7. Bildirim türleri `notification_kinds`'e.

**Kabul kriteri.** Zaman testi: etkinlik tamamlanır, her katılana bir anket e-postası, gelmeyenlere yok. PDF'de ğ, ş, İ doğru. Doğrulama çalışır, iptal gizler.

**Yapma.** Check-in mantığı, diğer şablonlar, etkinlik formu. Ücretli PDF servisi.

**Arjen yapacak.** SQL Editor'de 018.

---

## CP-25: Kartla ödeme altyapısı (bayrakla KAPALI)

**Issue başlığı:** `CP-25: iyzico kart ödemesi altyapısı, varsayılan olarak tamamen kapalı (migration 019)`

**Ön koşul.** CP-13 ve CP-16 birleşti.

**Amaç.** Kartla ödeme tamamen yazılsın ama **kapalı** dursun: ileride anahtar ve tek ayar ile açılabilsin. Kapalıyken kart ödemesiyle ilgili hiçbir şey görünmez ve erişilemez. Havale ve elden ödeme tek canlı yöntem kalır.

**Dokunulacak dosyalar.** Yeni `supabase/migrations/019_card_payments.sql`, `supabase/rollback/019_down.sql`, `supabase/tests/019_card_payments.sql`, `src/lib/payments/card/` (`provider.ts` arayüzü, `iyzico.ts`, `mock.ts`, `flags.ts`), `src/app/api/payments/card/start/route.ts`, `callback/route.ts`, `refund/route.ts`, `src/components/events/CardPaymentButton.tsx`, `tests/payments/card/**`, `docs/card-payments.md`; `FeePaymentModal.tsx` (yalnızca bayrak doğruysa `CardPaymentButton`); `package.json`/`package-lock.json` yalnızca `iyzipay`; `.env.example` (sona ekleme, değer yok); `tests/security/route-matrix.ts` (sona ekleme).

**Yapılacaklar.**
1. Kod yazmadan önce iyzico Checkout Form ve iade belgelerinin güncel hâlini oku; kullandığın API sürümünü PR'a yaz.
2. **İki anahtar birlikte gerekli:** ortam `PAYMENTS_CARD_ENABLED=true` (boşsa kapalı) ve etkinlik bazında `events.card_payment_enabled` (varsayılan false; yalnızca ortam anahtarı açıksa admin düzenleyebilir) ve sağlayıcı anahtarları var. Tek kontrol noktası `flags.ts`'teki `isCardPaymentAvailable(event)`; false ise rotalar 404, arayüz hiçbir şey çizmez.
3. Migration 019: ödeme yöntemine `card` değeri; `card_payment_sessions (id, payment_id, provider, provider_token_hash, conversation_id, amount, currency, status: created|succeeded|failed|expired|refunded, created_at, completed_at, failure_code)`; `start_card_session(payment_id)` (ödemenin sahibi, ödeme bekliyor, açık talep yok) ve yalnızca `service_role`'ün çalıştırabildiği `confirm_card_payment(...)`.
4. `start`: oturum aç, sağlayıcıya tek kalemli sepet, alıcı verisi sağlayıcının zorunlu tuttuğu kadar; öğrenciden T.C. kimlik numarası **isteme**. Barındırılan form adresini dön (kart verisi bize hiç gelmez).
5. `callback`: gelen duruma güvenme; token ile sonucu sağlayıcıdan sorgula, konuşma kimliği, tutar, para birimi ve durumu kontrol et, sonra `confirm_card_payment`. Tekrar gelen çağrı zararsız.
6. Komisyon ayarı `app_settings.card_fee_mode`: `absorb` (varsayılan) veya `pass`.
7. Kanca: 30 dakikadan eski oturumları `expired` yap; `created` olanları sağlayıcıya bir kez sorarak uzlaştır.
8. Testler ve yerel geliştirme için sahte sağlayıcı. `docs/card-payments.md`: sandbox anahtarı alma, test kartları, tek bir test etkinliğinde açma, canlıya geçiş listesi.
9. Admin ayarlar kartı: "Kart ödemesi: Kapalı / Açık (sandbox) / Açık (canlı)".

**Kabul kriteri.** Bayrak kapalıyken kart arayüzü yok, rotalar 404, istemci paketinde sağlayıcı anahtarı yok (`grep`). Sahte sağlayıcıyla: başlat → başarılı callback → ödeme `paid` → e-posta sıraya girer; oynanmış tutar, tekrar callback ve süresi dolmuş oturum güvenle başarısız olur.

**Yapma.** Havale ve nakit akışları, OCR, mevcut ödeme durumları. Bayrağı açma, gerçek anahtar yazma.

**Arjen yapacak.** SQL Editor'de 019. Açmadan önce: hosting kararı (Vercel Hobby ticari kullanım için değil), iyzico üye işyeri sözleşmesi, sandbox ve canlı anahtarları Vercel'e eklemek, güvenlik incelemesi. Bunlar bitmeden `PAYMENTS_CARD_ENABLED` boş kalır.

---

## CP-26: Çoklu organizatör (topluluklar)

**Issue başlığı:** `CP-26: Birden fazla topluluğun kendi etkinliklerini yönetmesi (migration 020)`

**Ön koşul.** CP-16, CP-18, CP-24, CP-25 birleşti. Bu görev **tek başına** çalışır; açıkken başka görev açma.

**Amaç.** Birkaç öğrenci topluluğu kendi etkinliklerini yönetsin; her organizatör yalnızca kendi etkinliklerini, görevlilerini, katılımcılarını, dekontlarını ve raporlarını görsün. Platform admini her şeyi görür. Tek organizatörle bugünkü davranış aynen kalır.

**Dokunulacak dosyalar.** Yeni `supabase/migrations/020_organizations.sql`, `supabase/rollback/020_down.sql`, `supabase/tests/020_organizations.sql`, `src/app/admin/topluluklar/**`, `src/app/api/admin/organizations/**`, `src/lib/data/organizations.ts`, `src/components/admin/OrganizationSwitcher.tsx`, `tests/organizations/**`; `src/lib/auth/get-site-session.ts` ve `src/lib/auth/roles.ts` (yalnızca üyeliği oturuma eklemek); etkinlik, katılımcı, ödeme ve rapor listeleyen admin sayfa ve rotalarında yalnızca topluluk süzgeci (PR'da listele); `tests/security/route-matrix.ts` (sona ekleme).

**Yapılacaklar.**
1. `organizations (id, slug, name, logo_path, contact_email, iban, created_at, is_active)`, `organization_members (organization_id, profile_id, role: owner|organizer, created_at)`. Migration "Buluşuruz" adlı bir topluluk oluşturur, var olan bütün etkinlikleri ona bağlar, sonra `events.organization_id not null`.
2. `can_manage_event(event_id)` = platform admini veya etkinliğin topluluğunun sahibi/organizatörü. 006–019 arasındaki etkinlik kapsamlı politika ve RPC'lerdeki `is_admin()` kontrollerini bununla değiştir: yeni sürümlerini **020 içinde** `create or replace` ile yaz, eski dosyaları düzenleme. Canlıdaki 012/013 fonksiyonlarını bilmiyorsan dur ve PR'da sor (Bölüm 3, A-2). Rol değiştirme, topluluk oluşturma, ayarlar yalnızca platform admininde.
3. Oturum `organizations: [{ id, role }]` ve seçili topluluğu taşır; üyeliği olan kullanıcı admin panelini yalnızca kendi topluluklarıyla görür.
4. Etkinlik IBAN'ı varsayılan olarak topluluğun IBAN'ı.
5. `/admin/topluluklar` (platform admini): topluluk oluştur, var olan bir hesabı e-postasıyla sahip yap, pasifleştir. Sahipler kendi organizatör ve görevlilerini ekler/çıkarır.
6. Herkese açık etkinlik sayfası organizatör adını ve logosunu gösterir.

**Kabul kriteri.** Mevcut testler tek varsayılan toplulukla değişmeden geçer; `020_organizations.sql` yalıtım matrisi yeşil; route-matrix'e `organizer` rolü eklenmiş.

**Yapma.** Öğrenci akışları (organizatör adını göstermek dışında), ödeme mantığı.

**Arjen yapacak.** SQL Editor'de 020 (önce yedek: `docs/ops/`). Bu en riskli migration; Claude'dan PR incelemesi iste.

---

## CP-27: Otomatik organizatör ve sponsor raporları

**Issue başlığı:** `CP-27: Etkinlik bitince otomatik rapor ve sponsorlar için paylaşılabilir rapor bağlantısı`

**Ön koşul.** CP-24 ve CP-26 birleşti.

**Amaç.** Organizatörler ve sponsorlar sayılarını kimse derlemeden alsın.

**Dokunulacak dosyalar.** Yeni `src/app/admin/reports/[eventId]/page.tsx`, `src/app/api/admin/reports/[eventId]/pdf/route.ts`, `src/app/rapor/sponsor/[token]/page.tsx`, `src/lib/reports/*.ts`, `tests/reports/**`, şablon `src/emails/organizer-report-ready.tsx` (+ registry satırı); gerekirse `supabase/migrations/021_reports.sql` (+ rollback, test) yalnızca `report_links (token_hash, sponsor_id, expires_at, revoked_at)` ve bir toplama RPC'si için.

**Yapılacaklar.**
1. Etkinlik raporu: zamana göre kayıtlar, kart başına katılım oranı, gelmeyenler, bekleme listesinden alınanlar, ödemeler (beklenen, yönteme göre tahsil edilen, muaf, iade, açık), kasa durumu, anket sonuçları, 5'ten küçük grupları gizleyen bölüm/sınıf dağılımı. Web sayfası + PDF (`pdf-lib`) + CSV. Hesaplar CP-18'in `src/lib/data/reports.ts` fonksiyonlarını yeniden kullanır.
2. Kanca: etkinlik tamamlandıktan 24 saat sonra topluluk sahiplerine bir `organizer_report_ready` e-postası. Başka e-posta yok.
3. Sponsor raporu: admin sponsor başına paylaşım bağlantısı oluşturur (90 gün, iptal edilebilir); yalnızca toplu sayılar ve logo yerleşimi, kişisel veri yok.

**Kabul kriteri.** Rapor toplamları tohum verisinde doğrudan SQL ile eşleşir; e-posta tamamlanan etkinlik başına bir kez; sponsor bağlantısının süresi dolar.

**Yapma.** CP-18 sayfaları (yalnızca bağlantı ekle).

**Arjen yapacak.** 021 yazıldıysa SQL Editor'de çalıştır.

---

## CP-28: Uçtan uca tarayıcı testleri (Playwright)

**Issue başlığı:** `CP-28: Yerel Supabase üzerinde Playwright ile uçtan uca öğrenci, görevli ve admin akışları`

**Ön koşul.** CP-16, CP-17, CP-20 birleşti.

**Amaç.** Ana akışların gerçek tarayıcıda, gerçek (yerel) Supabase'le çalıştığını CI'da kanıtlamak.

**Dokunulacak dosyalar.** Yeni `playwright.config.ts`, `tests/e2e/**`, `scripts/e2e-setup.sh`; `package.json` (yalnızca `devDependencies`'e `@playwright/test` ve betik), `package-lock.json`; `.github/workflows/ci.yml` (yalnızca yeni iş).

**Yapılacaklar.**
1. CI'da `supabase start` (Docker, GitHub Actions destekler) + `next build && next start`. `scripts/e2e-setup.sh` veritabanını sıfırlar, tohumu uygular ve **yalnızca yerel** Auth admin API'siyle test kullanıcıları açar (admin, biri atanmış iki görevli, iki öğrenci).
2. Senaryolar (her biri bağımsız): öğrenci kayıt olur, yerel e-posta yakalayıcıdan onaylar, etkinliğe kaydolur, ödeme kodunu içeren PDF dekont yükler, "İnceleniyor" görür; admin onaylar, öğrenci QR'ı görür, atanmış görevli bütün kartları okutur, çift okutma mesajı; ret notu ve yeniden yükleme; nakit QR ve kasa devri; atanmamış görevli katılımcıları göremez; 375 px öğrenci sayfaları duman testi.
3. Bu iş ayrı bir CI işi olsun ve diğer işleri yavaşlatmasın (yalnızca `main`'e PR'da ve elle tetiklemede).

**Kabul kriteri.** E2E işi yeşil; toplam süre 15 dakikanın altında.

**Yapma.** Uygulama kodu ve migration. Gerçek Supabase projesine bağlanma. Testlerde Resend.

---

## CP-29: Bellek depolarını ve ölü kodu sil, dokümanı güncelle

**Issue başlığı:** `CP-29: Bellek depolarını ve prototip kodunu sil, kurulum ve mimari dokümanını güncelle`

**Ön koşul.** CP-12..CP-28 birleşti (en azından CP-12, CP-13, CP-14, CP-16, CP-17, CP-18).

**Amaç.** Tek veri yolu (Supabase) kalsın, doküman gerçeği anlatsın.

**Dokunulacak dosyalar.** `src/lib/payments/payment-store.ts`, `src/lib/sponsors/sponsors-store.ts`, `src/lib/team/members-store.ts`, `src/lib/team/team-store.ts`, `src/lib/events/catalog-store.ts`, `src/lib/demo/registrations-store.ts`, `src/lib/demo/profiles-store.ts` ve yalnızca bunları import eden dosyalardaki import satırları; `src/app/api/qr/route.ts`; `README.md`, `docs/**` (`docs/ops/` hariç), `.env.example`; yalnızca silinen kodu test eden test dosyaları.

**Yapılacaklar.**
1. Her bellek modülü için `grep -rn` ile kalan importları bul; yoksa sil. Hâlâ biri kullanıyorsa o özelliği yeniden yazma, PR'da listele.
2. `GET /api/qr`'dan `token=` desteğini kaldır (`code=` yalnızca hâlâ kullanılıyorsa kalsın).
3. Çerez demo oturumu kalmadıysa `demoForbidden()` çağrılarını ve yardımcıyı kaldır; demo bandı kalsın.
4. Kimse okumuyorsa `CatalogEvent.assignedToStaff`'ı kaldır.
5. Kurum adları ve fakülte listeleri: `grep -rni` ile kod, doküman, yorum, tohum ve şablonları tara; `src/lib/faculty.ts`'teki listeyi kaldır, bölüm serbest metin olsun.
6. `docs/kurulum.md` ve `docs/mimari.md`: ücretsiz yığın (Vercel Hobby, Supabase Free, Resend Free, cron-job.org, GitHub Actions yedekleri, Sentry Developer, Cloudflare Turnstile), rotalar → `src/lib/data/*` → RPC/RLS, roller, ödeme ve check-in akışları, depolama. README hızlı başlangıç.
7. `.env.example`: kodun okuduğu her değişkenin (`process.env` araması) açıklamalı tam listesi, değer yok.

**Kabul kriteri.** `grep -rn "globalThis.__ems" src` boş; typecheck, lint, test, test:db, build geçer. Hiçbir özelliğin davranışı değişmez.

**Yapma.** Davranış değişikliği. Bu görev yalnızca ölü kod siler ve doküman günceller.

---

## CP-30: Sınıflardaki kalan hex renkleri token'a çevir

**Issue başlığı:** `CP-30: Tailwind sınıflarındaki kalan [#hex] renkleri marka token'larına çevir`

**Ön koşul.** Diğer her şey birleşti. Bu görev açıkken `src/`'de başka görev olmasın.

**Amaç.** `grep -rn "\[#[0-9A-Fa-f]\{6\}\]" src` ile bulunan sabit renkler en yakın token'a (`ink/grape/sun/mint/blush/canvas`) çevrilsin, görünüm değişmesin.

**Dokunulacak dosyalar.** `tailwind.config.ts` (gerekirse yeni adlandırılmış ton) ve yalnızca renk sınıfı değişen `src/` dosyaları.

**Yapılacaklar.** Sınıf içindeki `[#xxxxxx]`'i token'la değiştir, opaklık eklerini (`/5`, `/30`) koru. SVG öznitelikleri, QR seçenekleri ve satır içi stiller hariç. Önce/sonra ekran görüntüsü: `/`, `/etkinlikler`, bir etkinlik sayfası, `/login`, `/admin/events`, `/staff`; 375 ve 1280 px.

**Kabul kriteri.** Yukarıdaki `grep` boş (veya kalanlar PR'da gerekçeli). Ekran görüntüleri aynı. Build, lint, test geçer.

**Yapma.** Mantık, düzen, metin, renk dışındaki sınıflar.

---

# Bölüm 3: Copilot'un yapamadığı işler (Arjen veya Claude yapar)

Copilot'un canlı veritabanına, Supabase paneline, Vercel'e, cron-job.org'a ve sırlara erişimi yok. Aşağıdakiler Copilot'a **verilmez**.

| Kod | İş | Kim | Neyi açar |
|---|---|---|---|
| A-1 | QR-01 (QR check-in Supabase'de) ve RCPT-01 (dekont depolama) için hazır kodu `main`'e almak. Kod hazır, `main`'e temiz uygulanıyor; testler çalıştırılıp Arjen onaylayınca Claude iter. | Claude (Arjen onayıyla) | CP-11, CP-12 |
| A-2 | Canlıda uygulanmış ama `main`'de olmayan 012 (kayıt onayı) ve 013 (etkinlik görevli izinleri) migration'larını içeren Arjen dalı: `main`'e alınacak mı, nasıl? Karar Arjen'in, birleştirme Claude'un. | Arjen karar, Claude uygular | CP-16, CP-26 |
| A-3 | 014'ün ikinci yarısını (`run_maintenance`) canlıya uygulamak. | Claude (Arjen onayıyla) | Bakım işi, bekleme listesi kancası |
| A-4 | cron-job.org işleri: bakım 15 dk, bildirimler 10 dk, Supabase uyanık tutma günde bir, sağlık 5 dk (`docs/automation.md`, "cron-job.org kurulumu"). | Arjen | Otomasyonun çalışması |
| A-5 | Vercel ortam değişkenleri: `CRON_SECRET`, `CHECKIN_TOKEN_SECRET` (bir kez üret, asla değiştirme), `NEXT_PUBLIC_APP_URL`, `DEVELOPER_EMAILS`, Turnstile anahtarları (`docs/bot-protection.md`), Sentry (`docs/monitoring.md`). | Arjen | CP-13 ve sonrası canlıda |
| A-6 | Copilot'un her migration PR'ı birleşince SQL Editor'de dosyayı çalıştırmak, sonra tipleri yeniden üretmek. | Arjen çalıştırır, Claude tipleri üretir | CP-22..CP-27 |
| A-7 | Supabase panelinde "leaked password protection" ayarı (ücretsiz planda varsa). | Arjen | Güvenlik |
| A-8 | Yasal metinlerin hukukçu kontrolü ve KVKK saklama sürelerinin onayı. | Arjen | CP-22 canlıya |
| A-9 | Kart ödemesi açılmadan önce: hosting kararı, iyzico üye işyeri sözleşmesi, sandbox/canlı anahtarlar, güvenlik incelemesi. | Arjen, inceleme Claude | CP-25'in açılması |
| A-10 | Her büyük PR'ın (özellikle migration'lı) güvenlik incelemesi. Projede "CP-xx PR'ını incele" demen yeterli. | Claude | Birleştirme kararı |
