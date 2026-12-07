# E-posta bildirimleri (Resend)

Buluşuruz kayıt, ödeme ve etkinlik olaylarında öğrencilere e-posta gönderir. İlke: **az ama işe yarar e-posta.**
Her e-posta ya bir işlemin sonucunu bildirir ya da kişinin yapması gereken bir şeyi hatırlatır; aynı şey iki kez gitmez.

## Hangi e-posta ne zaman gider?

| Tür | Ne zaman | Ne zaman GİTMEZ | Kapatılabilir mi? |
| --- | --- | --- | --- |
| `registration_confirmed` | Ücretsiz etkinliğe kayıt | | Hayır (işlemsel) |
| `payment_due` | Ücretli etkinliğe kayıt: tutar, IBAN, ödeme kodu, adımlar | Gönderilmeden önce ödeme tamamlandıysa | Hayır |
| `payment_reminder` | Kayıttan 48 saat sonra hâlâ ödeme yoksa, **kayıt başına bir kez** | Dekont incelemedeyse, etkinliğe 24 saatten az kaldıysa | Evet ("hatırlatmalar") |
| `payment_confirmed` | Havale onaylandı veya elden ödeme teslim alındı (teslim alan görevlinin adıyla) | | Hayır |
| `payment_rejected` | Dekont reddedildi; admin notu ve yeniden yükleme adımları | | Hayır |
| `payment_waived` | Ücret muaf tutuldu | | Hayır |
| `registration_cancelled` | Kaydı **admin** iptal etti veya iade gerekiyor | Öğrenci kendi ödemesiz kaydını iptal ettiyse (ekranda gördü) | Hayır |
| `refund_completed` | İade yapıldı | | Hayır |
| `event_reminder_24h` | Başlangıca 24 saatten az, 3 saatten çok kala. Ödeme eksikse uyarı içerir | Son 24 saatte kayıt olduysa; etkinlik kaydırıldıysa; 2 saat hatırlatması zaten gittiyse | Evet |
| `event_reminder_2h` | Başlangıca 2 saatten az, 15 dakikadan çok kala | Son 3 saatte kayıt olduysa | Evet (ayrıca kapatılabilir) |
| `event_changed` | Saat, bitiş veya yer değişti. **15 dakika içindeki düzenlemeler tek e-postada** | Değişiklik gönderimden önce geri alındıysa | Evet ("değişiklikler") |
| `event_cancelled` | Gelecekteki etkinlik arşivlendi veya silindi | | Hayır |
| `waitlist_seat_open` | Bekleme listesinden otomatik kayıt: sıra geldi, kayıt yapıldı (ücretliyse 24 saat içinde ödeme). Bu kayıt için `registration_confirmed` / `payment_due` gönderilmez (015) | | Hayır |

Ek olarak Supabase Auth e-postalarının şablonları `supabase/templates/` altında:
`confirm_signup`, `reset_password`, `magic_link`, `email_change`.

### Dil (Türkçe / İngilizce)

Her e-postanın Türkçe ve İngilizce sürümü var. Kişinin dili `notification_preferences.email_locale` sütununda (`tr` varsayılan):

- Sitede dil seçiciden İngilizce (veya Türkçe dışında herhangi bir dil) seçen, oturum açmış kullanıcının e-posta dili otomatik olarak `en` olur; Türkçeye dönünce `tr`.
- `/eposta-tercihleri` sayfasında "E-posta dili" seçimiyle elle değiştirilebilir. Sayfa da kişinin diline göre Türkçe veya İngilizce açılır.
- Tarih, saat ve para biçimleri dile göre değişir (`17 Nisan 2027 Cumartesi · 09.30` / `Saturday, 17 April 2027 · 09:30`). Saat dilimi her zaman İstanbul.
- Etkinlik adı, yeri ve admin notları (ör. dekont red nedeni) girildiği dilde kalır.
- Supabase Auth e-postalarında her dosya iki dili de içerir; Supabase kullanıcı metadata'sında `locale: "en"` görürse İngilizce, yoksa Türkçe gönderir
  (`{{ if and .Data .Data.locale (eq .Data.locale "en") }}…{{ else }}…{{ end }}`). SEC-02 kayıt formu signup sırasında bu alanı sitenin diline göre doldurmalı.

### Gereksiz e-postayı önleyen kurallar

- **Tekilleştirme:** her bildirimin benzersiz bir `dedupe_key` değeri var (`payment-due/<kayıt>`, `reminder-24h/<kayıt>/<başlangıç>` …).
  Tetikleyici veya cron iki kez çalışsa da ikinci satır oluşmaz. Aynı anahtar (içerik özetiyle) Resend'e
  idempotency key olarak gider; yeniden denemede çift e-posta çıkmaz.
- **Gönderim anında son kontrol:** `claim_notifications()` her satırı göndermeden hemen önce yeniden doğrular:
  kayıt iptal mi, etkinlik kaydı mı, ödeme yapıldı mı, kişi bu türü kapattı mı, adres bounce aldı mı?
  Geçerliliğini yitiren satır `skipped` olur ve nedeni `skip_reason` sütununda kalır.
- **Sessiz saatler:** 22.00–08.00 (İstanbul) arasında acil olmayan e-postalar (24 saat hatırlatması, ödeme
  hatırlatması, değişiklik, iade) sabah 08.00'e ertelenir. 2 saat hatırlatması, iptal ve kayıt/ödeme sonuçları beklemez.
- **Günlük sınır:** kişi başı günde en fazla 4 isteğe bağlı e-posta (bir hata olursa bile kimse yağmura tutulmaz).
- **Bounce / şikâyet:** Resend webhook'u kalıcı bounce veya spam şikâyetinde adresi kapatır; o adrese bir daha yazılmaz.
- **Tek tıkla çıkış:** isteğe bağlı e-postalarda `List-Unsubscribe` + `List-Unsubscribe-Post` başlıkları (Gmail/Yahoo kuralı).
  Bağlantıyı tarayıcıda açmak kimseyi listeden çıkarmaz; sayfa önce sorar.

## Nasıl çalışır?

```
kayıt / ödeme / etkinlik değişikliği (RPC, admin paneli, SQL)
        │  veritabanı tetikleyicisi
        ▼
notification_outbox  ◀── enqueue_due_notifications()  (hatırlatmalar)
        │
        │  /api/cron/notifications  (10 dakikada bir, Authorization: Bearer CRON_SECRET)
        ▼
claim_notifications()  → son kontrol, tercihler, sessiz saatler
        ▼
React Email şablonu → Resend (idempotency key) → finish_notification()
```

E-postaları uygulama kodu değil **veritabanı tetikleyicileri** sıraya koyar. Bu yüzden kayıt ve ödeme akışları
Supabase'e taşındığı anda (Wave C: REG-01, PAY-02, EVT-01) e-postalar ek kod gerekmeden çalışmaya başlar.
Bugünkü bellek içi demo verisi Supabase'e yazmadığı için demo akışları e-posta üretmez.

Dosyalar:

- `supabase/migrations/011_notifications.sql`: tablolar, tetikleyiciler, cron fonksiyonları (`rollback/011_down.sql`, `tests/011_notifications.sql`)
- `src/emails/`: şablonlar (`components/ui.tsx` ortak tasarım)
- `src/lib/email/`: ayarlar, biçimlendirme, imzalı bağlantılar, şablon kaydı, gönderici, cron döngüsü
- `src/app/api/cron/notifications`, `src/app/api/webhooks/resend`, `src/app/api/notifications/{preferences,unsubscribe}`
- `src/app/eposta-tercihleri`: oturum açmadan (e-postadaki imzalı bağlantıyla) veya giriş yapmış kullanıcı için tercih sayfası
- `src/app/api/admin/email-preview`: admin için örnek verili önizleme

## Önizleme

- Admin olarak `/api/admin/email-preview` → tüm şablonların listesi, `?kind=payment_due` HTML, `&format=text` düz metin, `&lang=en` İngilizce.
- `npm run email:export` → `.email-preview/` altına her şablonun HTML ve metin hâli; Supabase Auth şablonlarını da
  `supabase/templates/` altına yeniden üretir.
- `npm run email:dev` → React Email'in canlı önizleme sunucusu (`localhost:3001`).
- **Admin → E-posta testi** (`/admin/eposta-testi`): 13 bildirim + 4 Supabase auth şablonu, Türkçe/İngilizce önizleme ve
  "Kendime gönder". `POST /api/admin/email-test` seçilen tek şablonu örnek veriyle, konusu `[TEST] ` ile başlayarak
  **yalnızca oturumdaki adminin Supabase Auth'ta onaylı e-postasına** yollar (istekten adres alınmaz; demo oturumu gönderemez).
  `notification_outbox`'a yazmaz, dedupe'u etkilemez; `EMAIL_DRY_RUN` / `EMAIL_ALLOWLIST` bu el ile testlere uygulanmaz.
  Kullanıcı başına dakikada 5, saatte 40 gönderim (sunucu örneği başına, bellek içi). Kayıt: `email_test_send` log satırı
  (adres yazılmaz), Resend'de `category=test` etiketi. `EMAIL_FROM` yoksa `onboarding@resend.dev` kullanılır; bu gönderen
  yalnızca Resend hesabı sahibinin adresine teslim eder.

## Canlıya alma adımları (Arjen)

Hiçbiri otomatik yapılmadı; sırası önemli.

1. **Alan adı:** Resend'de gönderim için bir alt alan adı ekle (ör. `bildirim.alanadi.com`), SPF/DKIM kayıtlarını DNS'e gir, doğrula.
   Ana alan adının itibarını korumak için alt alan adı önerilir. DMARC kaydı (`p=none` ile başla) ekle.
2. **API anahtarı:** Resend'de yalnızca "Sending access" yetkili, bu alan adıyla sınırlı bir anahtar oluştur.
3. **Vercel ortam değişkenleri:** `RESEND_API_KEY`, `EMAIL_FROM` (ör. `Buluşuruz <merhaba@bildirim.alanadi.com>`),
   `EMAIL_REPLY_TO`, `EMAIL_LINK_SECRET` (`openssl rand -base64 48`), `NEXT_PUBLIC_APP_URL` (bağlantılar için şart).
   İlk hafta staging'de `EMAIL_ALLOWLIST=@senin-alanin.com` veya `EMAIL_DRY_RUN=true` ile dene.
4. **Migration:** `011_notifications.sql` dosyasını Supabase SQL Editor'da çalıştır (001–010'dan sonra).
5. **Cron:** cron-job.org'da 10 dakikada bir `GET https://<site>/api/cron/notifications`, başlık
   `Authorization: Bearer <CRON_SECRET>`. (Vercel Hobby cron'u günde bir kez çalıştığı için hatırlatmalara yetmez.)
6. **Webhook:** Resend → Webhooks → `https://<site>/api/webhooks/resend`, olaylar `email.bounced` ve `email.complained`.
   Verilen `whsec_...` değerini `RESEND_WEBHOOK_SECRET` olarak ekle.
7. **Supabase Auth SMTP:** Authentication → SMTP Settings: host `smtp.resend.com`, port `465`, kullanıcı `resend`,
   şifre = Resend API anahtarı (ayrı bir anahtar önerilir), gönderen aynı alan adı. Sonra Authentication → Email Templates
   altında dört şablonun içeriğini `supabase/templates/*.html` dosyalarından, konu satırlarını da aynı adlı
   `*.subject.txt` dosyalarından yapıştır (ikisi de dile göre Türkçe/İngilizce seçen koşulu içerir).

Yeni alan adı ilk günlerde düşük hacimle ısınmalı (Resend: yeni alan adında ilk gün ~150 e-posta).

## Görev planıyla ilişki

- **D7 (ertelenen özellikler)** e-posta bildirimlerini Gate 2 sonrasına bırakmıştı; bu çalışma şemayı ve şablonları şimdiden hazırlar,
  gönderim ancak 1–7. adımlar yapılınca başlar.
- **D8 / OPS-01:** Auth için özel SMTP bu adımlardaki 7. maddeyle karşılanır; OPS-01 runbook'u Resend'i sağlayıcı olarak yazabilir.
- **REG-01, PAY-02, EVT-01:** bu görevler bellek içi depoları Supabase RPC'lerine taşırken e-posta için ek iş yapmaz;
  tetikleyiciler `event_registrations`, `payments` ve `events` tablolarını dinler. EVT-01 ayrı bir "iptal" durumu eklerse
  `_notify_event_update` içinde `archived` yerine o kullanılmalı.
- **SEC-02:** kayıt doğrulama ve şifre sıfırlama e-postaları için `supabase/templates/` hazır.
- **TEST-02 / SR:** `tests/011_notifications.sql` ve `tests/email/` kapsamı; route matrisine yeni rotalar eklendi.
- **Bekleme listesi** (migration 015, WAIT-01): yer açılınca sıradaki kişi otomatik kaydedilir ve tek e-posta alır:
  `waitlist_seat_open`, `payload.promoted = true` (`event`, `registration_no`, `hold_until`, `payment`), şablon
  `src/emails/waitlist-promoted.tsx`. Listeye katılmak veya çıkmak e-posta göndermez.
- `src/types/database.ts` yeni tabloları henüz içermiyor; migration uygulandıktan sonra `supabase gen types` ile yenilenmeli.
