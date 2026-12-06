# Ortamlar, gizli anahtarlar ve izleme

Buluşuruz'un hangi ortamda neyle çalıştığını, hangi anahtarın nereye girdiğini ve kimin neye erişebildiğini anlatır. Hedef: **sıfır işletme maliyeti** (yalnızca ücretsiz planlar) ve elle hatırlanması gereken iş bırakmamak.

İlgili belgeler: [migrations-and-rollback.md](migrations-and-rollback.md), [backup-and-restore.md](backup-and-restore.md), [incident-checklist.md](incident-checklist.md), [../email-notifications.md](../email-notifications.md).

## 1. Ortamlar

Supabase Free bir organizasyonda **en fazla iki etkin proje** verir. Bu yüzden ayrı bir demo projesi yok: staging aynı zamanda demo ortamıdır.

| Ortam | Supabase | Vercel | Veri | Kim kullanır |
| --- | --- | --- | --- | --- |
| Yerel | Docker'da yerel Postgres (`npm run test:db`) veya `supabase start` | `npm run dev` | `supabase/seed.sql` + sahte veri | Geliştirici, ajanlar |
| Staging + demo | İkinci Free proje (ör. `Bulusuruz-staging`, Frankfurt) | Preview ortamı (her PR ve `main` dışı dallar) | Yalnızca sahte veri ve demo hesapları | Arjen, ajanların E2E testleri, demo ziyaretçileri |
| Üretim | `Bulusuruz` (Frankfurt, `eu-central-1`) | Production ortamı, `main` dalı, bulusuruz.vercel.app | Gerçek öğrenci ve ödeme verisi | Gerçek kullanıcılar |

Kurallar:

- Staging'e **hiçbir zaman** gerçek kişi verisi kopyalanmaz. Üretim yedeği staging'e geri yüklenmez; geri yükleme testi atılacak bir Docker konteynerinde yapılır (bkz. backup-and-restore.md).
- Eski Sydney projesi duraklatılmış durumda ve boş: silinebilir. `App` projesi bu uygulamayla ilgisiz.
- Free projeler 7 gün hareketsiz kalınca uyur. Üretimi uygulamanın keepalive cron'u, staging'i `.github/workflows/backup.yml` içindeki `keepalive` işi her gün uyandırır (`STAGING_SUPABASE_URL`, `STAGING_SUPABASE_ANON_KEY` sırları girilince).
- Bölge: veri Türkiye'ye en yakın AB bölgesinde (Frankfurt) tutulur. KVKK açısından yurt dışına aktarım sayılır; aydınlatma metninde belirtilmeli (KVKK-01).

### Ücretsiz plan sınırları (Aralık 2026)

| Servis | Sınır | Bizim önlemimiz |
| --- | --- | --- |
| Supabase Free | 500 MB veritabanı, 1 GB Storage, 5 GB çıkış trafiği/ay, 2 etkin proje, 7 gün sonra uyku, **otomatik yedek yok**, PITR yok | GitHub Actions ile günlük şifreli yedek, haftalık geri yükleme testi; Storage dosyaları yalnızca haftada bir indirilir (trafik) |
| Vercel Hobby | Günde bir Vercel cron, 300 sn fonksiyon, 1 saat log | Sık işler cron-job.org'dan; hatalar Sentry'de (MON-01) |
| Resend Free | Günde 100, ayda 3.000 e-posta | Supabase Auth e-postaları da aynı kotadan düşer (bkz. 3. bölüm) |
| GitHub Actions | Açık repoda ücretsiz; özel repoda ayda 2.000 dakika | Yedek işi ~3-6 dk/gün, haftalık test ~5 dk |

## 2. Ortam değişkenleri

Kaynak: `.env.example`. Değerler **yalnızca** Vercel'de (Settings > Environment Variables) ve yerelde `.env.local` içinde durur; repoya, PR'a, sohbete yazılmaz.

| Değişken | Yerel | Preview (staging) | Production | Not |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yerel/staging | staging | üretim | Herkese açık |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yerel/staging | staging | üretim | Herkese açık, RLS korur |
| `SUPABASE_SERVICE_ROLE_KEY` | staging | staging | üretim | **Gizli.** RLS'yi aşar; yalnızca sunucuda |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | boş (Vercel URL'i) | `https://bulusuruz.vercel.app` veya alan adı | QR ve e-posta bağlantıları |
| `CRON_SECRET` | rastgele | ayrı rastgele | ayrı rastgele | cron-job.org başlığında `Authorization: Bearer …` |
| `DEMO_MODE`, `NEXT_PUBLIC_DEMO_MODE` | `true` olabilir | `true` (staging demo) | **boş** | Üretimde demo girişi kapalı |
| `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD`, `DEMO_STAFF_EMAIL`, `DEMO_STAFF_PASSWORD`, `DEMO_STUDENT_EMAIL`, `DEMO_STUDENT_PASSWORD` | isteğe bağlı | staging demo hesapları | **boş** | Şifreler gizli |
| `DEVELOPER_EMAILS` | isteğe bağlı | Arjen | Arjen | Adres repoya yazılmaz |
| `ALLOWED_EMAIL_DOMAINS` | boş | boş veya kısıtlı | karar Arjen'in | Kayıt olabilecek e-posta alanları |
| `KVKK_CONSENT_VERSION` | boş | metin tarihi | metin tarihi | Aydınlatma metni değişince güncellenir |
| `RESEND_API_KEY` | boş | staging için ayrı anahtar | üretim anahtarı | **Gizli** |
| `EMAIL_FROM`, `EMAIL_REPLY_TO` | boş | doğrulanmış alan adı | doğrulanmış alan adı | |
| `EMAIL_LINK_SECRET` | rastgele | ayrı rastgele | ayrı rastgele | **Gizli**, 32+ karakter |
| `EMAIL_DRY_RUN` | `true` | `true` | boş | Staging gerçek öğrenciye yazmaz |
| `EMAIL_ALLOWLIST` | ekibin adresleri | ekibin adresleri | boş | |
| `RESEND_WEBHOOK_SECRET` | boş | staging webhook | üretim webhook | **Gizli** |

Diğer görevlerle gelen değişkenler (birleşince `.env.example`'a eklenir): `CHECKIN_TOKEN_SECRET` (QR-01, **bir kez üretilir, asla döndürülmez**), `EVENT_DELETE_SECRET` (EVT-01), Sentry DSN'leri (MON-01), Turnstile anahtarları (BOT-01). Her gizli değer ortam başına **ayrı** üretilir: `openssl rand -base64 48`.

`CHECKIN_TOKEN_SECRET`: üretimde bir kez üretilir, Vercel'e girilir ve ayrıca şifre yöneticisinde (ör. Bitwarden) saklanır. Değişirse daha önce verilen bütün QR biletleri geçersiz olur ve kayıtlı şifreli belirteçler okunamaz; döndürme ancak yeniden şifreleme göçüyle yapılır.

### GitHub sırları (Settings > Secrets and variables > Actions)

| Ad | Tür | Değer |
| --- | --- | --- |
| `SUPABASE_DB_URL` | secret | Üretim, **Session pooler** bağlantı dizesi (Connect > Session pooler). Doğrudan `db.<ref>.supabase.co` adresi Free planda yalnızca IPv6'dır, GitHub sunucuları ona ulaşamaz |
| `SUPABASE_URL` | secret | `https://<ref>.supabase.co` (üretim) |
| `SUPABASE_SERVICE_ROLE_KEY` | secret | Üretim service role / secret anahtarı (Storage indirme ve keepalive için) |
| `BACKUP_AGE_RECIPIENT` | secret | `age1…` ile başlayan **açık** anahtar |
| `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_ANON_KEY` | secret | Staging keepalive (isteğe bağlı) |
| `BACKUPS_ENABLED` | variable | `true` (zamanlanmış yedeği açar) |

### Erişim kuralı

- **Ajanlar (Claude dahil) üretim anahtarlarını hiçbir zaman almaz**, üretim veritabanına bağlanmaz, üretimde SQL çalıştırmaz. Üretimdeki her adımı Arjen yapar; ajan yalnızca betik ve talimat hazırlar.
- Ajanlar yerel veritabanıyla çalışır; staging'e erişim yalnızca TEST-02 E2E için ve yalnızca staging anahtarlarıyla.
- Repo herkese açık: CI logları ve artifact'ler de herkese açıktır. Loglara veri, anahtar veya sayım basılmaz; yedekler yalnızca şifreli yüklenir.

## 3. Üretim gereksinimleri (Gate 2 öncesi)

- [ ] **Plan:** Supabase Free (karar D9). Free'de otomatik yedek olmadığı için `backup.yml` açık ve son 3 gün yeşil olmalı.
- [ ] **Bölge:** Frankfurt (`eu-central-1`), seçildi.
- [ ] **Özel SMTP:** Supabase'in varsayılan e-postası yalnızca organizasyon ekibine ve saatte 2 e-posta gönderir; öğrenci kaydı onayı için özel SMTP şart ([Supabase Auth SMTP](https://supabase.com/docs/guides/auth/auth-smtp)). Authentication > Emails > SMTP Settings: sunucu `smtp.resend.com`, port `465`, kullanıcı `resend`, şifre Resend API anahtarı, gönderen doğrulanmış alan adından. Resend'de alan adının SPF ve DKIM (ve önerilen DMARC) kayıtları doğrulanmış olmalı.
- [ ] **E-posta tavanı:** Resend Free günde 100 e-posta. Kayıt onayı, şifre sıfırlama gibi Auth e-postaları uygulamanın bildirimleriyle **aynı kotayı** kullanır. Özel SMTP açılınca Supabase saatte 30 e-posta ile başlar (Authentication > Rate Limits); Resend'in günlük sınırını aşmayacak bir değer seçin.
- [ ] **E-posta onayı açık** (Authentication > Sign In / Providers > Email > Confirm email).
- [ ] **Yönlendirme URL'leri** yalnızca uygulama alan adları (Authentication > URL Configuration): Site URL `https://bulusuruz.vercel.app` (veya alan adı), Redirect URLs yalnızca bu alan adının `/**` yolları. Staging projesinde Vercel preview desenleri.
- [ ] **`CHECKIN_TOKEN_SECRET`** üretildi, Vercel Production'a girildi, şifre yöneticisinde saklandı.
- [ ] **Captcha** (BOT-01) ve **admin MFA** (SEC-02) açık.
- [ ] Demo değişkenleri üretimde boş.

## 4. İzleme (ücretsiz)

Ayrıntılı kurulum MON-01'in `docs/monitoring.md` belgesinde. Kısaca:

- **Hata izleme:** Sentry Developer (ücretsiz, AB bölgesi), "yeni hata → e-posta" uyarısı. Vercel log drain'leri Hobby'de yok; Sentry bunun yerine geçer.
- **Çalışma kontrolü:** UptimeRobot veya cron-job.org ile 5 dakikada bir `/api/health` (MON-01; o gelene kadar `/api/public/supabase-status`), hata olunca e-posta.
- **Supabase:** Dashboard > Logs (Free'de 1 gün geriye) ve Reports. Free planda log uyarısı kurulamıyor; Auth ve API hatalarını Sentry ile uygulama tarafında yakalıyoruz. Haftalık gözle: Dashboard > Usage (veritabanı ve Storage boyutu, çıkış trafiği).
- **cron-job.org:** her işte "başarısız olunca bildir" açık.
- **Yedekler:** `backup.yml` başarısız olursa GitHub, repo sahibine e-posta atar (Settings > Notifications > Actions: "Only notify for failed workflows" açık olmalı).
- **Bağımlılıklar:** Dependabot haftalık PR açar (`.github/dependabot.yml`); güvenlik güncellemeleri için Settings > Code security > Dependabot alerts ve security updates açık, secret scanning push protection açık.
