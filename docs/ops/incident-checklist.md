# Olay (incident) kontrol listesi

Site çöktüyse, veri bozulduysa veya bir anahtar sızdıysa sırayla uygula. Önce zararı durdur, sonra düzelt, sonra bildir.

## 0. Kim

| Rol | Kişi | Ulaşım |
| --- | --- | --- |
| Olay sorumlusu, veri sorumlusu adına karar veren | Arjen | (telefon/e-posta: şifre yöneticisinde, repoya yazılmaz) |
| Yedek kişi | Arjen'in belirleyeceği bir ekip üyesi | |
| Servisler | Supabase destek (Dashboard > Support), Vercel destek, Resend destek | Free planda yanıt garantisi yok |

Olay başladığında bir **olay notu** aç (tarih-saat, ne görüldü, ne yapıldı, kim yaptı). KVKK bildirimi ve sonraki inceleme bu nota dayanır.

## 1. İlk 15 dakika: zararı durdur

- [ ] Ne oluyor? Sentry, `/api/health`, Vercel > Deployments ve Logs, Supabase > Logs.
- [ ] **Son deploy sebep olduysa:** Vercel > Deployments > önceki sağlam sürüm > *Instant Rollback*.
- [ ] **Bakım modu gerekiyorsa** (veri bozuluyor, yetkisiz erişim sürüyor):
  - Vercel > Project `ku-activity` > Security > Deployment Protection > *Vercel Authentication* > **All Deployments** (Eylül 2026'dan beri her planda ücretsiz, [duyuru](https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan)): ziyaretçiler Vercel giriş sayfası görür, uygulama durur. Kaldırmak için "Standard Protection"a geri al.
  - Supabase tarafında yazmayı durdurmak için: Dashboard > Project Settings > **Pause project** (Free'de mümkün; yeniden açılması birkaç dakika sürer). Veri korunur.
  - cron-job.org işlerini geçici olarak kapat (bildirimler, bakım).
- [ ] **Yedek al** (Actions > Backup > Run workflow, `full`), olay anının kopyası olsun. Veri zaten bozulduysa bu yedek sağlam yedeğin yerine geçmez: son sağlam artifact'i belirle ve 30 günlük süresi dolmadan indir.

## 2. Sızan anahtarı iptal etme

| Anahtar | Nasıl döndürülür | Sonra |
| --- | --- | --- |
| Supabase **service role / secret** | Dashboard > Project Settings > API Keys: yeni secret anahtar oluştur, eskisini sil (eski JWT anahtarları kullanılıyorsa JWT secret'ı döndür: bu anon anahtarını da değiştirir) | Vercel `SUPABASE_SERVICE_ROLE_KEY` ve GitHub sırrı güncelle, yeniden deploy |
| Supabase **anon / publishable** | Aynı sayfa | Vercel `NEXT_PUBLIC_SUPABASE_ANON_KEY`, **yeniden derleme** gerekir (build sırasında okunur) |
| Veritabanı şifresi | Dashboard > Database > Reset database password | GitHub `SUPABASE_DB_URL` güncelle |
| `CRON_SECRET` | `openssl rand -base64 48` | Vercel + cron-job.org başlıkları |
| Demo hesap şifreleri (`DEMO_*_PASSWORD`) | Staging Supabase > Authentication > Users > şifreyi değiştir | Vercel Preview değişkenleri |
| `RESEND_API_KEY` | Resend > API Keys: yenisini oluştur, eskisini sil | Vercel + Supabase SMTP şifresi (aynı anahtar kullanılıyorsa) |
| `EMAIL_LINK_SECRET`, `RESEND_WEBHOOK_SECRET`, `EVENT_DELETE_SECRET` | Yeniden üret | Eski bağlantılar/kodlar geçersiz olur; kabul edilebilir |
| **`CHECKIN_TOKEN_SECRET`** | **DÖNDÜRME.** Değişirse verilmiş tüm QR biletler ve şifreli belirteçler geçersiz olur. Sızdıysa önce QR-01 sahibine yeniden şifreleme göçü yazdır, sonra döndür | |
| age özel anahtarı | Yeni çift üret, `BACKUP_AGE_RECIPIENT` güncelle, eski artifact'leri sil (Actions > çalıştırma > Artifacts) | |
| GitHub hesabı | Şifre + 2FA, Settings > Sessions, kişisel erişim anahtarları | |

Döndürmeden sonra: Supabase > Logs ve `audit_logs` tablosunda sızıntı ile döndürme arasındaki erişimlere bak.

## 3. Kişisel veri ihlali: KVKK bildirimi

Kişisel veri yetkisiz kişilerce ele geçirildiyse (ör. sızan service anahtarıyla öğrenci listesi okunduysa) 6698 sayılı KVKK **m. 12/5** uygulanır. Kurul'un **24.01.2019 tarihli ve 2019/10 sayılı** kararına göre:

- [ ] **Kurul'a bildirim:** ihlalin öğrenilmesinden itibaren **en geç 72 saat** içinde, Kurum'un "Kişisel Veri İhlal Bildirim Formu" ile (kvkk.gov.tr > Veri İhlali Bildirimi, çevrim içi kanal). Tüm bilgiler hazır değilse elde olanla bildir, eksikleri sonra tamamla; gecikirse gecikmenin gerekçesini yaz.
- [ ] **İlgili kişilere bildirim:** etkilenen kişiler belirlendikten sonra **makul en kısa sürede**, doğrudan (e-posta) ve anlaşılır dille: ne oldu, hangi veriler, olası sonuçlar, alınan önlemler, başvuru için iletişim yolu.
- [ ] **Kayıt:** ihlali, etkilerini ve alınan önlemleri kayıt altına al ve Kurul incelemesi için sakla (olay notu).
- [ ] Siber olay boyutu varsa 7545 sayılı Siber Güvenlik Kanunu kapsamındaki bildirim yükümlülüğünü de değerlendir.

Kaynaklar: [KVKK, Veri İhlali Bildirimi](https://www.kvkk.gov.tr/Icerik/5362/Veri-Ihlali-Bildirimi), [Kurul Kararı 2019/10 (İngilizce metin)](https://www.kvkk.gov.tr/Icerik/6647/The-Board-Decision-No-2019-10-of-24-01-2019-about-Procedures-and-Principles-of-Personal-Data-Breach-Notification-). Kurallar Aralık 2026 itibarıyla kontrol edildi; bildirim yapmadan önce Kurum sitesindeki güncel formu ve süreyi yeniden kontrol et. Hukuki tereddütte bir avukata danış.

Not: ödeme kartı bilgisi sistemde tutulmaz (kart ödemesi kapalı); dekontlar IBAN ve ad içerebilir, bu yüzden dekont sızıntısı da ihlal sayılır.

## 4. Düzelt ve geri dön

- [ ] Veri bozulduysa: [migrations-and-rollback.md](migrations-and-rollback.md) karar ağacı ve [backup-and-restore.md](backup-and-restore.md).
- [ ] `validate.sql` → 0 sorun.
- [ ] Bakım modunu kaldır, cron işlerini aç, her rolle duman testi.
- [ ] Bir gün sonra: kısa olay sonrası inceleme (ne oldu, neden, tekrar olmaması için hangi görev açılmalı) ve olay notunu kapat.
