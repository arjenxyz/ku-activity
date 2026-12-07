# Copilot için proje kuralları (Buluşuruz)

Bu dosyayı GitHub Copilot (coding agent ve chat) her görevde okur. Görev listesi: `docs/copilot-gorevleri.md`.

## Proje

- Ürün adı **Buluşuruz** (`APP_NAME`, `src/lib/brand.ts`). Bağımsız, kişisel bir etkinlik yönetim uygulaması.
- **Hiçbir üniversite, fakülte veya kurum adı yazma.** Kod, yorum, test verisi, doküman ve commit mesajı dahil. Yeni logo/kurum görseli ekleme. Repo adındaki `ku-` önekini metinlerde kullanma.
- Next.js 15.5 App Router, React 18, TypeScript (strict), Tailwind 3, Supabase (Auth + Postgres + Storage), Resend, Vitest, Node 22.
- Arayüz metni önce Türkçe, sonra İngilizce. Kullanıcıya görünen hata metinleri `src/lib/i18n/error-messages.ts` üzerinden gelir; ham hata mesajını kullanıcıya gösterme.
- Roller: `admin`, `staff`, `student` (`src/lib/auth/roles.ts`). API rotaları `requireRole()` (`src/lib/auth/require-role.ts`) ile korunur.
- Tasarım: `bz-*` sınıfları ve `grape/ink/sun/mint/blush` renk token'ları (`src/app/globals.css`, `tailwind.config.ts`). Yeni renk paleti uydurma.

## Dokunma

- **Canlı veritabanı, Supabase projesi, Vercel ayarları, ortam değişkenleri ve sırlar.** Bunlara erişimin yok; bunları gerektiren bir şey bulursan PR açıklamasına "Arjen'in yapması gereken" başlığıyla yaz.
- **Migration ekleme veya değiştirme** (`supabase/migrations/`, `supabase/rollback/`). 012–019 numaraları başka işlere ayrılmıştır. Bir görev açıkça migration istemiyorsa SQL yazma.
- `src/types/database.ts` elle düzenlenmez (üretilir).
- `.github/workflows/backup.yml`, `scripts/db/`, `docs/ops/` (yedekleme ve geri yükleme) yalnızca görev açıkça söylerse.
- Yeni ücretli servis, yeni bağımlılık veya büyük sürüm yükseltmesi ekleme. Çalışma maliyeti sıfır kalmalı (Vercel Hobby, Supabase Free, Resend Free).
- Görevin "Dokunulacak dosyalar" listesi dışına çıkma. Gerekirse PR açıklamasında nedenini yaz.

## Kurallar

- `tests/security/route-matrix.ts` **yalnızca sona ekleme** yapılır (append-only). Var olan satırı silme veya değiştirme; rota kaldırıyorsan ilgili satırları görevde açıkça izin verilmişse kaldır.
- Bir API rotası ekler veya değiştirirsen route-matrix'e satırlarını ekle.
- E-postayı uygulama kodu göndermez: veritabanı `notification_outbox` tablosuna yazar, cron gönderir. Doğrudan Resend çağrısı ekleme.
- Gizli bilgi (anahtar, token, e-posta adresi, telefon) test verisine, loga veya koda yazılmaz. Test verisi uydurma ve nötr olsun.
- Commit mesajları ve PR açıklaması Türkçe olabilir; PR açıklamasında ne değişti, nasıl test edildi, ekran görüntüsü (UI değiştiyse) bulunsun.

## Bitirmeden önce (hepsi geçmeli)

```bash
npm ci
npm run typecheck
npx next lint
npm test
```

`npm run test:db` yerel Postgres 16 ister; CI'da çalışır. SQL'e dokunmadıysan yerelde çalıştırman gerekmez.
`npx next build` sahte ortam değişkenleriyle çalışır: `.github/workflows/ci.yml` içindeki `env` değerlerini kullan.
