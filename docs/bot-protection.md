# Bot koruması (BOT-01)

Sahte kayıtları, betikle yapılan denemeleri ve form spam'ini **ücretsiz** durdurur. Anahtar
girilmezse hiçbir şey değişmez: formlar eskisi gibi çalışır (yerel, CI, anahtarsız deploy).

## Ne korunuyor

| Akış | Nerede | Koruma |
| --- | --- | --- |
| Kayıt | `/login?panel=register` → `POST /api/auth/signup` | Turnstile (Supabase doğrular), bal küpü `website`, en az 3 sn doldurma süresi, IP özeti başına saatte 5 deneme, geçici e-posta alan adları |
| Giriş | `/login` | Turnstile (Supabase doğrular) |
| Şifre sıfırlama | `/login` → "Şifremi unuttum" | Turnstile (Supabase doğrular) |
| Doğrulama e-postasını tekrar gönderme | `/login`, `/auth/confirmed` | Turnstile (Supabase doğrular) |

- **Turnstile** (Cloudflare): görünmez çalışır; yalnızca şüpheli tarayıcıda küçük bir kutu açılır.
  Jetonu Supabase Auth doğrular; uygulama sunucusu site anahtarı tanımlıyken jetonsuz kayıt isteğini
  Supabase'e hiç göndermeden reddeder.
- **Hız sınırı**: `rate_limit_hit` (AUTO-01, migration 014) ile. Ham IP saklanmaz; anahtar
  `HMAC-SHA256(IP, tuz)` özetidir. 014 henüz uygulanmadıysa sınır sessizce atlanır.
- **Geçici e-posta**: `src/lib/bot/disposable-domains.ts` içindeki 50 alan adı (ve alt alan adları)
  reddedilir. `ALLOWED_EMAIL_DOMAINS` doluysa yalnızca o liste geçerlidir.
- `src/lib/bot/turnstile.ts` içindeki `verifyTurnstile()` Supabase Auth'tan geçmeyen yeni herkese
  açık sunucu formları içindir (3 sn zaman aşımı; Cloudflare kesintisinde istek geçer ama
  `degraded: true` döner, o istek için daha sıkı sınır uygulayın).

## Kurulum (Arjen, bir kez, 10 dakika)

Sıra önemli: **önce Vercel, sonra Supabase.** Supabase'te CAPTCHA'yı site anahtarı yayına
çıkmadan açarsanız giriş, kayıt ve şifre sıfırlama "Güvenlik doğrulaması tamamlanamadı" hatası verir.

1. **Cloudflare Turnstile penceresi** (ücretsiz, kredi kartı gerekmez)
   - https://dash.cloudflare.com → hesap aç / giriş yap → sol menüde **Turnstile** → **Add widget**.
   - Widget name: `Buluşuruz`. Hostname: `bulusuruz.vercel.app` (özel alan adı alınca onu da ekleyin).
   - Widget mode: **Managed**. Pre-clearance: **No**. **Create**.
   - Çıkan **Site Key** ve **Secret Key**'i kopyalayın.
2. **Vercel** → proje `ku-activity` → Settings → Environment Variables (Production ve Preview):
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = Site Key
   - `TURNSTILE_SECRET_KEY` = Secret Key
   - (İsteğe bağlı) `IP_HASH_SALT` = rastgele uzun bir değer (`openssl rand -base64 32`). Boşsa
     service role anahtarından türetilir; bir kez koyduktan sonra değiştirmeyin.
   - **Redeploy** edin (site anahtarı build sırasında okunur).
   - Yeni deploy'da `/login` sayfasını açıp normal giriş yapabildiğinizi kontrol edin.
3. **Supabase** (proje `Bulusuruz`) → Authentication → **Attack Protection** (bazı panellerde
   "Bot and Abuse Protection") → **Enable CAPTCHA protection** → Provider: **Cloudflare Turnstile**
   → Secret key: aynı Secret Key → Save.
4. Kontrol: gizli pencerede `/login` → kayıt formunu doldurun; e-posta gelmeli. Yanlış şifreyle giriş
   "E-posta veya şifre hatalı" demeli, "Güvenlik doğrulaması" dememeli.

**Demo projesi**: Demo girişi (`/api/demo/login`) sunucudan jetonsuz giriş yapar. Ayrı demo
Supabase projesinde CAPTCHA'yı **açmayın**.

## Yerel geliştirme ve testler

Anahtarları boş bırakın. Gerçek pencereyi denemek isterseniz Cloudflare'in test anahtarları:

- Her zaman geçen: site `1x00000000000000000000AA`, gizli `1x0000000000000000000000000000000AA`
- Her zaman kalan: site `2x00000000000000000000AB`, gizli `2x0000000000000000000000000000000AA`

Testler: `npx vitest run tests/bot`.

## Sorun giderme

- **Herkes "Güvenlik doğrulaması tamamlanamadı" alıyor**: Supabase'teki gizli anahtar Vercel'deki
  site anahtarıyla aynı pencereye ait değil, ya da hostname listesinde alan adı yok. Acil durumda
  Supabase'te CAPTCHA'yı kapatın; site eski haline döner.
- **Kutu hiç görünmüyor**: Normal. "Managed" mod çoğu kişiye görünmez.
- **Aynı ağdan çok kayıt (ör. etkinlikte ortak Wi-Fi)**: saatte 5 sınırı `src/lib/bot/rate-limit.ts`
  içindeki `RATE_RULES.signup` ile değiştirilir.
