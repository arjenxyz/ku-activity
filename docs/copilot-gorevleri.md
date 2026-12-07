# GitHub Copilot görev listesi

Bu dosyadaki her görev **tek başına bir GitHub issue** olarak verilebilir ve Copilot'a (coding agent) atanabilir. Görevler canlı veritabanına, Supabase'e, Vercel'e veya sırlara dokunmaz; yalnızca repo kodu, testler ve dokümanla çalışır. Genel kurallar `.github/copilot-instructions.md` içinde, Copilot bunları her görevde kendisi okur.

Son kontrol: 2026-12-07, `main` @ `f7386be`.

## Nasıl kullanılır

1. GitHub'da **New issue** aç.
2. Başlığa görevin `Issue başlığı` satırını, gövdeye görevin **tamamını** (başlıktan bir sonraki göreve kadar) yapıştır.
3. Issue'yu **Copilot**'a ata. Copilot bir dal açar, PR hazırlar ve seni inceleyici olarak ekler.
4. PR'da CI (typecheck, lint, test, test:db, build) yeşil olmadan birleştirme.
5. Aynı anda en fazla 3-4 Copilot görevi aç. "Çakışma" satırında aynı dosyaya dokunan görevler yazıyor; onları aynı anda açma.

## Şu an başka yerde yürüyen işler (Copilot'a verme)

Otomasyon (AUTO-01), bekleme listesi (WAIT-01), takvim (CAL-01), bot koruması (BOT-01) ayrı olarak geliştiriliyor. QR check-in'in Supabase'e taşınması (QR-01) ve dekont depolama (RCPT-01) henüz `main`'de değil. Bunlarla ilgili dosyalara dokunan görev bu listeye alınmadı; dokunanlar "Bekliyor" diye işaretli.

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
