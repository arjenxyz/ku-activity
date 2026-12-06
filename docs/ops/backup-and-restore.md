# Yedekleme ve geri yükleme

Supabase Free planda **hiç otomatik yedek yok** ve veritabanı yedekleri Storage dosyalarını (dekontlar, logolar) içermez ([Supabase Backups](https://supabase.com/docs/guides/platform/backups)). Bu yüzden yedeği kendimiz alıyoruz, ücretsiz olarak GitHub Actions ile.

## 1. Ne, ne zaman, nerede

| | Her gün 03:30 (İstanbul) | Pazar günleri ve elle çalıştırma (`full`) |
| --- | --- | --- |
| Veritabanı: roller, şema, veri (`supabase db dump`) | ✓ | ✓ |
| Storage: `receipts`, `public-assets` dosyaları | | ✓ |
| Geri yükleme testi (`restore-verify.sh`) | | ✓ |

- İş: `.github/workflows/backup.yml`, betikler: `scripts/db/backup.sh`, `scripts/db/restore-verify.sh`, `scripts/db/validate.sql`.
- Çıktı: tek dosya `bulusuruz-production-<zaman>.tar.gz.age`, **age ile şifreli**, GitHub Actions artifact'i olarak **30 gün** saklanır (Actions > Backup > ilgili çalıştırma > Artifacts).
- Repo herkese açık olduğu için artifact'ler de herkese açıktır: içerik yalnızca özel anahtarla açılır. Özel anahtar GitHub'a hiç girmez.
- Storage dosyaları haftada bir indirilir: Free planın aylık 5 GB çıkış trafiğini korumak için.
- 30 gün saklama KVKK ile de uyumlu: silinen bir kişinin verisi en geç 30 gün sonra yedeklerden de kalkar.
- Haftalık test şifrelemeden **önceki** dosyaları, iş içinde atılacak bir `supabase/postgres` Docker konteynerine geri yükler, `validate.sql` çalıştırır, tablo satır sayılarını yedeğin manifestosuyla ve Storage dosyalarını `storage.objects` ile karşılaştırır. Bozuk yedek işi kırmızı yapar, GitHub Arjen'e e-posta atar.

## 2. Bir kerelik kurulum (Arjen)

1. **age anahtar çifti üret** (kendi bilgisayarında, internete bağlı bir servise yüklemeden):
   - Windows: `winget install FiloSottile.age` (veya https://github.com/FiloSottile/age/releases), sonra `age-keygen -o bulusuruz-backup.key`
   - Çıktıdaki `Public key: age1...` satırı **açık** anahtardır.
   - `bulusuruz-backup.key` dosyası **özel** anahtardır: iki ayrı yerde çevrimdışı sakla (ör. şifreli USB + şifre yöneticisinde güvenli not). Kaybolursa yedekler açılamaz; sızarsa yeni çift üret ve sırrı değiştir.
2. **GitHub > Settings > Secrets and variables > Actions**:
   - Secrets: `SUPABASE_DB_URL` (Dashboard > Connect > **Session pooler** dizesi, şifre içinde), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_AGE_RECIPIENT` (`age1...`). İsteğe bağlı: `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_ANON_KEY`.
   - Variables: `BACKUPS_ENABLED` = `true`.
3. **İlk çalıştırma:** Actions > Backup > Run workflow (`full` işaretli). Yeşil olmalı. Sonra 4. bölümdeki el ile açma testini bir kez yap.
4. **Bildirim:** GitHub > Settings (kişisel) > Notifications > Actions: başarısız iş e-postaları açık.

## 3. Elle yedek (her üretim migration'ından önce)

Actions > Backup > Run workflow > `full` işaretli > Run. Bitince artifact'in adını yayın notuna yaz. İstersen artifact'i indirip bilgisayarında da sakla.

Kendi bilgisayarından çalıştırmak istersen (Docker ve Supabase CLI gerekir):

```bash
export SUPABASE_DB_URL='...' SUPABASE_URL='...' SUPABASE_SERVICE_ROLE_KEY='...'
export BACKUP_AGE_RECIPIENT='age1...'
bash scripts/db/backup.sh            # ~/bulusuruz-backups/ altına .age dosyası yazar
```

Betik anahtarları yalnızca ortam değişkenlerinden okur ve hiçbirini ekrana basmaz.

## 4. Elle açma testi (üç ayda bir)

CI özel anahtarı hiç görmediği için "dosyayı gerçekten açabiliyor muyum" sorusunu yalnızca sen cevaplayabilirsin:

```bash
# Artifact'i indir ve zip'ten çıkar, sonra:
docker run -d --name restore-test -p 54329:5432 -e POSTGRES_PASSWORD=postgres supabase/postgres:17.6.1.054
sleep 30
RESTORE_DB_URL=postgresql://supabase_admin:postgres@127.0.0.1:54329/postgres \
BACKUP_SOURCE=./bulusuruz-production-....tar.gz.age \
BACKUP_AGE_IDENTITY_FILE=/yol/bulusuruz-backup.key \
bash scripts/db/restore-verify.sh      # sonunda PASS yazmalı
docker rm -f restore-test
```

Gate 2'den önce bu testin staging yedeğiyle bir kez PASS vermesi gerekir (master plan).

## 5. Tam geri yükleme (felaket)

Kaynak: Supabase'in CLI ile yedek/geri yükleme yöntemi. Hedef boş bir proje olmalı (yeni Free proje; eski proje bozuksa duraklat veya sil, Free'de iki etkin proje sınırı var).

1. Siteyi bakıma al ([incident-checklist.md](incident-checklist.md)).
2. Yedeği aç: `age -d -i bulusuruz-backup.key dosya.tar.gz.age | tar -xzf - -C geri-yukleme/`
3. Yeni projenin **Session pooler** dizesiyle:
   ```bash
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql --dbname "$NEW_DB_URL"
   ```
4. **Storage politikalarını yeniden kur:** `storage` şeması dump'a girmez, bu yüzden `supabase/migrations/009_receipts_storage.sql` dosyasını SQL Editor'de bir kez daha çalıştır (tekrar çalıştırmaya uygundur; kovaları ve 7 politikayı kurar).
5. **Storage dosyalarını geri yükle** (yedekteki `storage-index.tsv`'den):
   ```bash
   tail -n +2 storage-index.tsv | while IFS=$'\t' read -r bucket path sum bytes status; do
     [ "$status" = ok ] || continue
     enc=$(jq -rn --arg p "$path" '$p | split("/") | map(@uri) | join("/")')
     curl -sS -o /dev/null -w "%{http_code} $bucket\n" -X POST \
       -H "apikey: $NEW_SERVICE_KEY" -H "Authorization: Bearer $NEW_SERVICE_KEY" \
       -H "x-upsert: true" --data-binary @"storage/$bucket/$path" \
       "$NEW_SUPABASE_URL/storage/v1/object/$bucket/$enc"
   done
   ```
6. **Dump'a girmeyen ayarları yeniden yap:** Auth (özel SMTP, e-posta onayı, yönlendirme URL'leri, e-posta şablonları `supabase/templates/`, captcha, MFA), API anahtarları. [environments.md](environments.md) 3. bölümdeki listeyi kullan.
7. Vercel ortam değişkenlerini yeni projeye çevir (`NEXT_PUBLIC_SUPABASE_URL`, anon ve service anahtarları), GitHub sırlarını güncelle, yeniden deploy et.
8. `validate.sql` → 0 sorun. Her rolle duman testi. Bakımı kaldır.
9. Yedekle olay arasındaki kayıp aralığını yaz (en fazla 24 saat veritabanı, 7 gün dosya) ve etkilenenleri bilgilendir.

Kullanıcı şifreleri `auth.users` içinde özet olarak yedeklendiği için kullanıcılar aynı şifreyle girer. Oturumlar geçersiz olabilir; yeniden giriş yeterli.

## 6. Kısmi kurtarma (birkaç satır silindi veya bozuldu)

1. Yedeği 4. bölümdeki gibi yerel bir Docker konteynerine geri yükle (`restore-verify.sh` bunu yapar; konteyneri silme).
2. Gereken satırları oradan seç, kontrol et.
3. Üretime yalnızca bu satırları, SQL Editor'de, bir işlem içinde geri yaz; ardından `validate.sql`.

## 7. Sorun giderme

| Belirti | Neden / çözüm |
| --- | --- |
| `SUPABASE_DB_URL is not set` | GitHub sırrı eksik |
| `supabase db dump failed` | Proje uyumuş olabilir (Dashboard > Restore) veya şifre değişti; Session pooler dizesini yeniden kopyala |
| `objects are listed in the database but missing in Storage` | Veritabanında kaydı olan ama Storage'da dosyası olmayan nesne var: `validate.sql`'in `claim_receipt_missing_in_storage` satırına bak |
| Haftalık test `row count mismatch` | Yedek eksik yazılmış; elle yeni yedek al, tekrarlarsa incele |
| Restore testi Postgres sürüm hatası | `backup.yml` içindeki `RESTORE_IMAGE` sürümünü üretimin Postgres ana sürümüne (Dashboard > Settings > Infrastructure) eşit veya üstüne çek |
