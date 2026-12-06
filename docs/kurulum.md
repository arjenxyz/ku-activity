# Kurulum

## Gereksinimler

- Node.js 20+
- Bir Supabase projesi (demo modunda gezinmek için zorunlu değil)

## Lokal

```bash
cp .env.example .env.local
npm install
npm run dev
```

`npm install` sonunda `scripts/ensure-tessdata.mjs` çalışır ve Türkçe/İngilizce Tesseract dil paketlerini `src/lib/payments/tessdata/` altına indirir (git'e girmez). Elle tekrar çalıştırmak için: `npm run tessdata:ensure`.

## Ortam değişkenleri

| Değişken | Zorunlu | Açıklama |
|----------|---------|----------|
| `NEXT_PUBLIC_SUPABASE_URL` | Evet* | Supabase proje URL'i |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Evet* | Public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Evet* | Yalnızca sunucuda kullanılır, asla client'a çıkmaz |
| `NEXT_PUBLIC_APP_URL` | Hayır | Canlı adres (QR ve paylaşım linkleri için) |
| `CRON_SECRET` | Hayır | `/api/cron/supabase-keepalive` uç noktasını korur |

\* Demo hesaplarla gezinmek için boş bırakılabilir.

## Veritabanı

Migration'ları sırayla uygulayın: [supabase/README.md](../supabase/README.md).

## Vercel

1. Repoyu Vercel'e bağlayın, ortam değişkenlerini girin.
2. Supabase ücretsiz planı uykuya geçmesin diye `/api/cron/supabase-keepalive` için bir cron tanımlayabilirsiniz (`CRON_SECRET` ile).

## Komutlar

| Komut | Ne yapar |
|-------|----------|
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Üretim derlemesi |
| `npm run start` | Derlenmiş uygulamayı çalıştırır |
| `npm run lint` | ESLint |
| `npm run tessdata:ensure` | OCR dil paketlerini indirir |
