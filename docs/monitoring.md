# Hata izleme ve kesinti uyarıları (MON-01)

Amaç: Arjen panelleri izlemeden hataları ve kesintileri **e-postayla** öğrenir, maliyet **sıfır** kalır.

| Ne | Araç (ücretsiz) | Ne zaman e-posta gelir |
| --- | --- | --- |
| Uygulama hataları (sunucu, middleware, tarayıcı) | Sentry Developer planı: 5.000 hata/ay, 30 gün geçmiş, 1 kullanıcı | Yeni bir hata türü ilk kez görüldüğünde |
| Site / veritabanı kapalı, bakım işi takıldı | cron-job.org (zaten kullanılıyor) → `/api/health` her 5 dk | Üst üste başarısız kontrol olduğunda |
| Zamanlanmış işler hata verdi | cron-job.org her işin kendi bildirimi | İş başarısız olduğunda |

Vercel Hobby çalışma loglarını yalnızca 1 saat tutar; bu yüzden hatalar Sentry'ye gönderilir.

## Nasıl çalışır?

- **DSN yoksa Sentry tamamen kapalıdır.** `SENTRY_DSN` ve `NEXT_PUBLIC_SENTRY_DSN` boşken derleme Sentry'yi hiç paketlemez, hiçbir istek gitmez (yerel, CI, fork).
- **Yalnızca hatalar.** Performans izleme (tracing), oturum kaydı (replay), profil ve oturum sayımı kapalı: kotayı yerler ve kişisel veri yakalayabilirler.
- **Kişisel veri gitmez.** `src/lib/monitoring/scrub.ts` her olayı göndermeden önce temizler: çerezler, `authorization` başlıkları, IP, istek gövdeleri, sorgu dizeleri ve kullanıcı bilgisi silinir; e-posta, telefon, IBAN, UUID (kayıt/QR kodları), JWT ve uzun anahtarlar metinlerde `[redacted]` olur; `studentNumber`, `full_name`, `iban`, `password` gibi alanlar içerik ne olursa olsun `[redacted]` olur. SDK'nın kendi veri toplayıcıları da kapalı (`dataCollection`).
- **Gürültü süzülür.** `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, doğrulama hataları, `AbortError`, 4xx durumlu hatalar, tarayıcı eklentileri ve Next.js yönlendirmeleri gönderilmez. Tarayıcı hatalarının yarısı örneklenir (`sampleRate: 0.5`), art arda aynı hata bir kez sayılır.
- **Reklam engelleyici sorunu yok.** Tarayıcı olayları kendi alan adımızdaki `/monitoring` yoluna gider, sunucu bunları yalnızca bizim DSN'imiz için Sentry'ye iletir.
- **Yakalanan 500'ler de gelir.** Sunucuda `console.error` (ör. `logServerError`) Sentry'ye iletilir, temizlenerek.
- **Okunabilir hata satırları** için source map'ler yalnızca `SENTRY_AUTH_TOKEN` varsa yüklenir ve yüklemeden sonra herkese açık çıktıdan silinir.

## `/api/health`

- Herkese açık: `{ "ok": true, "db": "ok", "time": "…" }`, veritabanı yanıt vermezse **503** ve `"db": "down"`. Sürüm, anahtar veya sayı döndürmez; önbelleğe alınmaz.
- `Authorization: Bearer <CRON_SECRET>` başlığıyla ayrıca `cron` alanı gelir: her zamanlanmış işin son başarılı çalışmasından bu yana geçen dakika (AUTO-01'in `automation_runs` tablosundan). `maintenance` işi 60 dakikadan uzun süredir çalışmadıysa `ok: false`, `stale: ["maintenance"]` ve **503** döner. Tablo henüz yoksa (AUTO-01 gelmeden) bu kontrol atlanır.

## Arjen'in yapacakları (bir kez, ~15 dakika)

### 1. Sentry hesabı ve proje
1. <https://sentry.io/signup/> adresinden ücretsiz hesap aç. Organizasyon oluştururken **Data Storage Location: European Union (Germany)** seç (sonradan değiştirilemez).
2. Deneme süresi biterse plan otomatik olarak ücretsiz **Developer** planına düşer; kart bilgisi girme.
3. *Create Project* → platform **Next.js** → alert ayarı "Alert me on every new issue" → proje adı `bulusuruz`.
4. Kurulum sihirbazının önerdiği `npx @sentry/wizard` komutunu **çalıştırma** (kurulum kodda hazır). Yalnızca **DSN**'i kopyala (*Settings → Projects → bulusuruz → Client Keys (DSN)*).
5. *Settings → Projects → bulusuruz → Security & Privacy*: **Data Scrubber** ve **Use Default Scrubbers** açık kalsın, **Prevent Storing of IP Addresses** aç.
6. *Alerts*: "A new issue is created → Send a notification to Issue Owners / Member (sen)" kuralının açık olduğunu kontrol et. Gürültü olursa "issue 1 saatte 10'dan fazla görüldüğünde" kuralı eklenebilir.

### 2. Vercel ortam değişkenleri
Vercel → ku-activity → *Settings → Environment Variables* (Production ve Preview):

| Değişken | Değer |
| --- | --- |
| `SENTRY_DSN` | Sentry DSN |
| `NEXT_PUBLIC_SENTRY_DSN` | Aynı DSN |
| `SENTRY_AUTH_TOKEN` (isteğe bağlı) | *Settings → Auth Tokens → Create Organization Token* (yalnızca source map yükleme yetkisi) |
| `SENTRY_ORG`, `SENTRY_PROJECT` (token varsa) | Organizasyon kısa adı, `bulusuruz` |

Sonra yeniden deploy et (değişkenler derlemede okunur).

### 3. Kesinti kontrolü (cron-job.org)
1. cron-job.org → *Create cronjob*: URL `https://bulusuruz.vercel.app/api/health`, her **5 dakika**.
2. *Advanced → Headers*: `Authorization: Bearer <CRON_SECRET>` (bakım işi takılırsa da uyarı gelsin diye).
3. *Notifications*: "Notify me when execution fails" açık, "after 2 failures" ve "when job succeeds again" açık.
4. Diğer tüm cron-job.org işlerinde (`notifications`, `maintenance`, `supabase-keepalive`) aynı başarısızlık bildirimini aç.

İstersen ikinci bir gözlemci olarak UptimeRobot'un ücretsiz planı (5 dakikalık HTTP kontrolü, e-posta uyarısı) aynı adrese eklenebilir; ücretsiz planı ticari olmayan kullanım içindir.

### 4. Deneme
1. Önizleme (Preview) ortamında tarayıcı konsolunda bir hata fırlat, ör. geliştirici araçlarında:
   `setTimeout(() => { throw new Error('Sentry deneme ayse@ornek.com 0532 123 45 67 TR330006100519786457841326') })`
   Not: konsoldan çalışan kod `sampleRate: 0.5` yüzünden her seferinde gitmeyebilir; 2-3 kez dene.
2. Sentry'de olay birkaç saniye içinde görünmeli ve mesajda e-posta, telefon ve IBAN `[redacted]` olmalı; *Request* bölümünde çerez, IP ve sorgu dizesi bulunmamalı.
3. `curl -i https://bulusuruz.vercel.app/api/health` → `200` ve `"db":"ok"`.

## Kota hesabı

5.000 hata/ay ≈ günde 160. Aynı hata türü tek "issue" olarak gruplanır, e-posta yalnızca yeni türde gelir. Kota dolarsa Sentry ay sonuna kadar yeni olay almaz, uygulama etkilenmez. *Stats* sayfasından kullanım izlenir; gerekirse `src/lib/monitoring/options.ts` içindeki `IGNORE_ERRORS` listesine gürültülü mesaj eklenir.
