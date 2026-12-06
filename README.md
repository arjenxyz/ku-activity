# Buluşuruz

Topluluk ve öğrenci etkinlikleri için kişisel bir yönetim uygulaması: etkinlik yayınlama, katılımcı kaydı, ücret/dekont takibi, QR ile giriş (check-in), sponsorlar ve etkinlik ekibi.

> **Bağımsızlık notu:** Buluşuruz bağımsız, kişisel bir projedir. Herhangi bir üniversite, fakülte veya resmî kurumla bağlantısı, ortaklığı ya da onayı yoktur.

Ürün adı tek yerden yönetilir: `src/lib/brand.ts` içindeki `APP_NAME`. Tasarım tokenları (renkler, yazı tipleri, gölgeler) `tailwind.config.ts` ve `src/app/globals.css` (`bz-*` sınıfları) içindedir.

## Kimler kullanır

| Rol | Nereden | Ne yapar |
|-----|---------|----------|
| Öğrenci | Ana site (`/`, `/etkinlikler`, `/kayitlarim`, `/qr`, `/profil`) | Etkinliklere kaydolur, ücret dekontu yükler, giriş QR'ını gösterir |
| Görevli (staff) | `/staff/*` | Kapıda QR okutur, nakit ödeme alır |
| Yönetici (admin) | `/admin/*` | Etkinlik, katılımcı, ödeme, sponsor, ekip ve raporları yönetir |

## Hızlı başlangıç

```bash
cp .env.example .env.local   # Supabase anahtarlarını doldurun
npm install                  # postinstall OCR dil paketlerini indirir
npm run dev                  # http://localhost:3000
```

Supabase olmadan da demo hesaplarla gezilebilir (`/login`, şifre `Demo1234`):
`admin@demo.local`, `staff@demo.local`, `ogrenci@demo.local`.

## Teknoloji

Next.js 15 (App Router) · React 18 · TypeScript · Tailwind CSS 3 · Supabase (Auth + Postgres) · tesseract.js (dekont OCR).

## Dokümanlar

- [docs/kurulum.md](docs/kurulum.md): lokal kurulum, ortam değişkenleri, Vercel
- [docs/mimari.md](docs/mimari.md): klasör yapısı, roller, veri katmanı
- [supabase/README.md](supabase/README.md): veritabanı şeması ve migration sırası
