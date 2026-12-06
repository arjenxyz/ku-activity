# Mimari

## Klasörler

| Yol | İçerik |
|-----|--------|
| `src/app/` | Sayfalar ve API route'ları (App Router) |
| `src/app/admin/*` | Yönetici paneli: etkinlikler, katılımcılar, ödemeler, check-in, sponsorlar, ekip, raporlar, ayarlar |
| `src/app/staff/*` | Görevli paneli: check-in ve nakit ödeme |
| `src/app/etkinlikler`, `kayitlarim`, `qr`, `profil`, `ekip` | Öğrenci tarafı (ana site) |
| `src/app/api/*` | Etkinlik, kayıt, ödeme, check-in, sponsor, ekip ve oturum uç noktaları |
| `src/components/` | Arayüz bileşenleri (`admin/`, `staff/`, `home/`, `ui/` …) |
| `src/lib/` | İş mantığı ve veri erişimi |
| `src/middleware.ts` | Rol bazlı yönlendirme ve erişim kontrolü |
| `supabase/migrations/` | Veritabanı şeması |
| `public/` | Logo, bayrak, sponsor logoları, service worker |

## Roller ve oturum

Roller `src/lib/auth/roles.ts` içinde: `student`, `staff`, `admin`. Middleware rolü iki yerden okur:

1. Supabase oturumu varsa `profiles.role`
2. Yoksa demo çerezi (`/api/demo/login`, hesaplar `src/lib/demo/accounts.ts`)

## Veri katmanı (güncel durum)

- **Supabase'e yazanlar:** yönetici etkinlik API'si, ekip ve profil.
- **Bellekte tutulanlar:** etkinlik kataloğu, kayıtlar, ödemeler, sponsorlar (`src/lib/**/*-store.ts`). Bunlar `globalThis` üzerinde yaşar; sunucu yeniden başlayınca sıfırlanır ve Vercel'de örnekler arasında paylaşılmaz.

Kalıcı kullanım için bu store'ların Supabase tablolarına taşınması gerekir; şema `supabase/migrations/` altında hazır.

## Ödeme ve OCR

Öğrenci banka dekontunu yükler; `src/lib/payments/ocr.ts` tesseract.js ile dekonttaki tutarı ve kayıt kodunu okur, yönetici `/admin/payments/reviews` ekranında onaylar. Nakit ödemeler görevli tarafından alınır ve emanet (custody) olarak izlenir.

## QR check-in

Her kayıt için rastgele bir giriş token'ı üretilir (`src/lib/checkin-token.ts`). QR'da kişisel veri bulunmaz; veritabanında yalnızca token hash'i tutulur.
