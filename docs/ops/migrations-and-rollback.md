# Migration yayını ve geri alma

Bir migration veya deploy kötü giderse öğrenci ve ödeme verisi kaybetmeden geri dönebilmek için. Üretimdeki her adımı **Arjen** yapar; ajanlar üretime bağlanmaz.

## 1. Yayın sırası (her migration için)

1. **Yedek al.** GitHub > Actions > Backup > *Run workflow* (`full` işaretli). Yeşil bitmesini bekle; artifact'in adını not et. Ayrıntı: [backup-and-restore.md](backup-and-restore.md).
2. **Staging'e uygula**, sonra staging'de `scripts/db/validate.sql` çalıştır (son sorgu **0 satır** dönmeli) ve E2E testlerini (TEST-02) koştur.
3. **Üretime uygula** (aşağıdaki iki yoldan biri).
4. **Üretimde `validate.sql`** çalıştır: 0 sorun satırı. Sorun varsa 3. bölümdeki karar ağacına git.
5. **Uygulamayı deploy et** (`main`'e push; Vercel production deploy). Duman testi: her rolden bir hesapla giriş, bir kayıt, bir QR okutma.

Migration'lar **bir sürüm boyunca geriye uyumlu** olmalı: yeni şema, o an yayında olan eski uygulama koduyla da çalışmalı (sütun eklenir, eski sütun bir sonraki sürümde kaldırılır; RPC imzası değişecekse yeni adla eklenir). Böylece 3. adım ile 5. adım arasında site bozulmaz ve deploy tek başına geri alınabilir.

### Üretime uygulama yolu A: SQL Editor (bugünkü yöntem)

Dashboard > SQL Editor'de migration dosyasının tamamını yapıştır, çalıştır. Ardından CLI geçmişi tutarlı kalsın diye kaydı ekle (yalnızca CLI'ye geçilecekse gerekli):

```sql
-- NNN ve ad, dosya adındaki gibi (ör. 011, notifications)
insert into supabase_migrations.schema_migrations (version, name)
values ('011', 'notifications') on conflict do nothing;
```

`supabase_migrations` şeması yoksa bu adımı atla; CLI'ye geçerken aşağıdaki `migration repair` aynı işi yapar.

### Üretime uygulama yolu B: Supabase CLI

`Bulusuruz` projesinde 001-010 SQL Editor'den uygulandı, **CLI geçmişi boş**. İlk `db push`'tan önce geçmiş onarılmazsa CLI hepsini yeniden çalıştırmaya çalışır. Bir kez:

```bash
export SUPABASE_DB_URL='<Session pooler bağlantı dizesi>'   # terminale yaz, dosyaya değil
supabase migration list --remote="$SUPABASE_DB_URL"           # "remote" sütunu boş görünür
supabase migration repair --status applied 001 002 003 004 005 006 007 008 009 010 --remote="$SUPABASE_DB_URL"
supabase db push --remote="$SUPABASE_DB_URL" --dry-run        # yalnızca henüz uygulanmamışlar listelenmeli
```

(Yerel bir kopyada denendi: onarımdan sonra `--dry-run` yalnızca eksik migration'ları gösteriyor.) Sonra her yayında `supabase db push --remote="$SUPABASE_DB_URL"`.

### validate.sql nasıl çalışır

- SQL Editor: dosyanın tamamını yapıştır. Editör son sonucu gösterir: **sorun listesi**. Boşsa sağlıklı.
- psql: `psql "$SUPABASE_DB_URL" -X -f scripts/db/validate.sql` hem tablo sayımlarını hem sorunları basar.
- Yalnızca okur (`begin transaction read only`). Kontroller: RLS'siz tablo, ücretli etkinlikte ödemesiz canlı kayıt, ödeme ile kaydın etkinliği uyuşmuyor, `amount_paid > amount_due`, parası alınmış ama emanetçisi olmayan ödeme, bir ödemede birden çok açık dekont, kapasiteyi aşan kayıt, Storage'da olmayan dekont, her yabancı anahtar için yetim satır.

## 2. Deploy'u geri alma (uygulama)

Vercel > Project `ku-activity` > Deployments > önceki sağlam production deploy > **Instant Rollback** (Hobby'de de var). Bu yalnızca kodu geri alır; veritabanı aynı kalır. Migration'lar geriye uyumlu olduğu için eski kod yeni şemayla çalışır.

## 3. Veritabanı geri alma: karar ağacı

```
Sorun nerede?
├─ Yalnızca şema, migration SONRASI henüz gerçek veri yazılmadı
│    → supabase/rollback/NNN_down.sql (en yeniden eskiye, tek tek)
│      → validate.sql → önceki uygulama sürümüne Vercel rollback
├─ Gerçek veri yazıldı, veri SAĞLAM (hata kodda veya şemanın bir parçasında)
│    → İLERİ DÜZELT: yeni bir migration (NNN+1) ile düzelt; down.sql ÇALIŞTIRMA
│      (down.sql yeni tabloları/sütunları düşürür, içindeki veriyi siler)
└─ Veri BOZULDU veya SİLİNDİ
     → Siteyi bakıma al (incident-checklist.md)
     → Hasar küçük ve sınırlıysa: yedeği atılacak bir veritabanına geri yükle
       (backup-and-restore.md, "Kısmi kurtarma") ve yalnızca etkilenen satırları geri kopyala
     → Hasar büyükse: son sağlam yedekten tam geri yükleme (backup-and-restore.md, "Tam geri yükleme");
       yedekten sonra gelen kayıtlar kaybolur: etkilenen kullanıcıları bilgilendir
```

`down.sql` kullanmadan önce: dosyayı oku, neyi düşürdüğünü gör, mutlaka yeni bir yedek al. Rollback dosyaları her migration ile birlikte yerelde up/down/up olarak test edilir (`npm run test:db`, `supabase/rollback/`).

## 4. Deploy dondurma

Wave C0 başından Gate 2'ye kadar **üretime deploy yok**: üretim Gate 1 sürümünde kalır. Vercel > Project `ku-activity` > Settings > Git > *Ignored Build Step* alanına şu komutu yazın (çıkış kodu 0 = derleme atlanır):

```bash
if [ "$VERCEL_ENV" = "production" ]; then exit 0; else exit 1; fi
```

Böylece `main`'e push'lar üretimi değiştirmez, preview (staging) derlemeleri sürer. Gate 2'de alanı boşaltın ve yukarıdaki yayın sırasını uygulayın.

Gate 2 sırası (master plan 9. adım): yedek → `migration repair` 001-010 → 011 ve sonrası → `validate.sql` → üretim ortam değişkenleri → cron-job.org işleri → Auth captcha, e-posta onayı, özel SMTP → deploy dondurma kalkar → her rolle duman testi.
