# Otomasyon (AUTO-01)

Buluşuruz'da rutin işleri bir insan hatırlamak zorunda değil. Hepsi veritabanındaki tek bir
fonksiyonda (`run_maintenance()`, migration `014_automation.sql`) ve iki e-posta fonksiyonunda
toplanır. Cron servisleri yalnızca bu fonksiyonları tetikler. Maliyet sıfırdır: cron-job.org
(ücretsiz), Vercel Hobby, Supabase Free, Resend Free.

## Zamanlanmış işler

| İş | Adres | Sıklık | Ne yapar |
|---|---|---|---|
| Bakım | `GET /api/cron/maintenance` | 15 dakikada bir | Aşağıdaki "Bakım adımları" |
| Bildirimler | `GET /api/cron/notifications` | 10 dakikada bir | Hatırlatmaları sıraya koyar, sıradaki e-postaları günlük bütçe içinde gönderir |
| Supabase uyanık tutma | `GET /api/cron/supabase-keepalive` | Günde bir | Ücretsiz Supabase projesinin 7 gün boşta kalınca durmasını engeller |
| Sağlık kontrolü | `GET /api/health` | 5 dakikada bir | Site, veritabanı ve bakım işinin tazeliği (bkz. `docs/monitoring.md`) |

Her çalıştırma `automation_runs` tablosuna yazılır (`maintenance` ve `notifications`). Kayıtlar 90 gün tutulur.
`/api/health`, bakım işi 60 dakikadan uzun süredir başarıyla bitmediyse 503 döner; cron-job.org da sana e-posta atar.

## Bakım adımları (`run_maintenance()`)

Her adım kendi alt-transaction'ında çalışır: biri hata verirse yalnızca o geri alınır, diğerleri devam eder ve
hata özetin `errors` alanına yazılır (yanıt 200, `ok: false`; `automation_runs.ok = false`). Her adım
idempotenttir: aynı dakikada iki kez çalışırsa ikinci çalıştırma hiçbir şey değiştirmez.

| Adım | Ne değişir | Kural |
|---|---|---|
| Kayıt kapanışı | `events.status`: `published`/`registration_open` → `registration_closed` | Son kayıt tarihi geçince; son kayıt tarihi yoksa etkinlik başlayınca. Dolu etkinlik **kapatılmaz** (kayıt zaten "Kontenjan dolu" der; bir iptal yeri yeniden açar, bekleme listesi çalışır). |
| Etkinlik tamamlama | `events.status` → `completed` | `ends_at` geçince (başlangıçla aynıysa başlangıç + 1 gün). `auto_complete = false` olan etkinlik tamamlanmaz. |
| Ödenmeyen kayıt iptali | `event_registrations.status` → `cancelled` | Ücretli etkinlikte ödeme `pending`, hiç ödeme yok, incelemede dekont yok, açık/kabul edilmiş elden ödeme yok ve kayıttan bu yana `events.payment_deadline_hours` (varsayılan 72) saat geçti. Yalnızca başlamamış etkinliklerde. Öğrenciye "ödemen süresinde gelmediği için yerin açıldı" e-postası gider (`registration_cancelled`, `reason: payment_timeout`). Denetim kaydı `registration.cancel`, `actor: system`. Ödeme satırı silinmez. |
| Elden ödeme QR'ları | `cash_handoffs` satırı silinir | Kullanılmamış ve süresi 1 günden fazla önce dolmuş olanlar (QR zaten 15 dakika geçerli). |
| Kasa devirleri | `custody_transfers.status` → `cancelled` | 24 saattir bekleyen devirler (`app_settings.custody_transfer_ttl_hours`). Denetim kaydı `custody.expire`. |
| Eski QR kopyaları | `event_registrations.checkin_token_encrypted` → boş | Bitişinden 30 gün geçmiş (`qr_retention_days`) tamamlanmış/arşivlenmiş etkinliklerde. Hash ve kayıt numarası kalır, raporlar bozulmaz. |
| Kancalar | Sonraki görevlerin adımları | `automation_hooks` tablosundaki her etkin fonksiyon kendi alt-transaction'ında çalışır; hata diğerlerini durdurmaz, `last_error` alanına yazılır. |
| Kota bekçisi | Adminlere `ops_alert` e-postası | Veritabanı > 400 MB, dosyalar > 800 MB veya Resend günlük bütçesi son 7 günün 3'ünde dolduysa. Uyarı türü başına haftada en fazla bir e-posta. |
| Saklama | Eski satırlar silinir | 90 günden eski `automation_runs`, 1 günden eski `rate_limits`. Ödeme ve denetim kayıtlarına dokunulmaz (bunlar KVKK-01'in işi). |

### Etkinlik başına ayarlar (`events`)

- `payment_deadline_hours` (varsayılan 72, boş = asla iptal etme)
- `auto_complete` (varsayılan açık)
- `status_override`: doluysa otomasyon bu etkinliğin durumuna **hiç** dokunmaz (admin elle yönetir)

"Devam ediyor" ayrı bir durum değildir: `starts_at` ile `ends_at` arasında olan etkinliği arayüz tarihlerden hesaplar
(`event_status` enum'unda `ongoing` yok; yeni değer eklemek bütün ekranları etkilerdi).

### Genel ayarlar (`app_settings`)

| Anahtar | Varsayılan | Anlamı |
|---|---|---|
| `resend_daily_budget` | 90 | Günde gönderilecek en fazla e-posta (Resend Free: 100) |
| `auth_mail_reserve` | 20 | Bunun Supabase Auth e-postalarına (kayıt onayı, şifre sıfırlama) bırakılan kısmı |
| `db_alert_bytes` | 419430400 (400 MB) | Veritabanı uyarı eşiği |
| `storage_alert_bytes` | 838860800 (800 MB) | Dosya alanı uyarı eşiği |
| `custody_transfer_ttl_hours` | 24 | Bekleyen kasa devrinin ömrü |
| `qr_retention_days` | 30 | Bitişten sonra QR kopyasının saklandığı gün |

Değiştirmek için Supabase SQL Editor: `update public.app_settings set value = '120' where key = 'resend_daily_budget';`

## E-posta bütçesi

Bildirim cron'u göndermeden önce `notification_send_budget()` ile bugün (Europe/Istanbul günü) kaç e-posta
gittiğine bakar. `gönderilen >= resend_daily_budget - auth_mail_reserve` olunca o gün başka satır almaz;
satırlar kuyrukta kalır ve ertesi gün önceliğe göre gider (ödeme ve kayıt e-postaları önce, hatırlatmalar sonra).
Gecikince anlamını yitiren isteğe bağlı e-postalar (ör. etkinlik başladıktan sonra hatırlatma) gönderimden hemen önce
`claim_notifications()` tarafından atlanır (`too_late`). Varsayılanlarla günde en fazla 70 bildirim e-postası gider.

## Diğer araçlar

- `rate_limit_hit(key, window_seconds, max)`: sabit pencereli sayaç. Çağrıyı bir isabet sayar; pencere içinde `max`'ı
  aşınca **true** (engelle) döner. Yalnızca sunucu (service role) çağırabilir. Anahtara ham IP yerine özet koy.
- `ops_usage()`: veritabanı boyutu, kova başına dosya alanı, outbox durumları, bugün/bu ay giden e-posta, bütçe,
  işlerin son çalışması ve kancalar. Admin paneli sunucudan service role ile çağırır.
- `notification_kinds`: bildirim türleri tablosu. Yeni tür eklemek için satır ekle (check constraint yok).
- `set notifications.suppress = 'on'` (oturum veya transaction içinde): seed ve toplu betiklerde e-posta sıraya girmez.
- Testlerde zaman yolculuğu: `set app.clock = '2027-01-01 10:00+03'`.

### Kanca eklemek (sonraki görevler)

```sql
create function public._waitlist_maintenance() returns jsonb ... ;   -- parametresiz, idempotent
insert into public.automation_hooks (name, fn, sort_order)
values ('waitlist', 'public._waitlist_maintenance()'::regprocedure, 10)
on conflict (name) do update set fn = excluded.fn;
```

Fonksiyon "şimdi" için `public._automation_now()` kullanmalı (testlerde `app.clock` çalışsın).

## cron-job.org kurulumu (Arjen)

Her iş için cron-job.org → **Create cronjob**:

1. **URL**: `https://bulusuruz.vercel.app/api/cron/maintenance`, **Schedule**: her 15 dakika.
2. **Advanced → Headers**: `Authorization` = `Bearer <CRON_SECRET>` (Vercel'deki `CRON_SECRET` ile aynı değer).
   Gizli anahtarı asla URL'ye koyma.
3. **Advanced → Request timeout**: 60 saniye. **Method**: GET.
4. **Notifications**: "Notify me when the cronjob fails" açık, "after 2 failures"; "when it succeeds again" açık.
5. Aynı adımları şu işler için tekrarla:
   - `/api/cron/notifications`, her 10 dakika
   - `/api/cron/supabase-keepalive`, günde bir (ör. 04:00)
   - `/api/health`, her 5 dakika (başlıkla; bkz. `docs/monitoring.md`)
6. Staging/demo projesi varsa aynı işleri onun adresiyle de kur (özellikle `supabase-keepalive`: ücretsiz proje 7 gün
   boşta kalırsa durur).

İlk çalıştırmadan sonra Supabase SQL Editor'da kontrol:

```sql
select job, started_at, finished_at, ok, summary from public.automation_runs order by id desc limit 5;
```

## Geri alma

`supabase/rollback/014_down.sql` (önce 015+ migration'ları geri al). Kayıt iptalleri ve durum değişiklikleri geri alınmaz;
gerekirse admin panelinden tek tek düzeltilir.
