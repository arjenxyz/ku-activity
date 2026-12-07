# ArjenHub ile giriş

Giriş sayfasında e-posta/şifre formunun altında **"ArjenHub ile giriş yap"** düğmesi çıkar. Akış OAuth2 yetki kodu + PKCE (S256) kullanır; doğrulama ArjenHub-Sign üzerinden yapılır (Google Authenticator kodu + ArjenHub uygulamasında onay).

ArjenHub kişisel bir SSO'dur: yalnızca ArjenHub sahibinin hesabı onay verebilir. Bu yüzden düğme **yeni hesap açmaz**. ArjenHub'ın döndürdüğü e-posta hem `ARJENHUB_ALLOWED_EMAILS` listesinde olmalı hem de bu sitede zaten var olan bir profile ait olmalıdır.

## Akış

1. Düğme → `GET /api/auth/arjenhub/start`: `state` ve PKCE doğrulayıcısı üretilir, 10 dakikalık httpOnly çereze (`bz_arjenhub_oauth`) yazılır, tarayıcı `{SSO}/authorize` adresine gider.
2. `*.supabase.co` HTML sunamadığı için ArjenHub, `/auth/arjenhub#arjenhub_gate=1&…` adresine geri döner; sayfa ArjenHub'ın `authorize-boot.js` betiğini yükler ve doğrulama kapısı ekrana çizilir.
3. Kod girilir, ArjenHub uygulamasında **Approvals** ekranından onaylanır → `/auth/arjenhub?code=…&state=…`.
4. Sayfa kodu `POST /api/auth/arjenhub/complete`'e gönderir. Sunucu state'i çerezle karşılaştırır, kodu `{SSO}/token`'da (PKCE, varsa client secret ile) jetona çevirir, `{SSO}/userinfo`'dan e-postayı okur.
5. E-posta izin listesindeyse ve aktif bir profile eşleşiyorsa, Supabase Admin `generateLink` + `verifyOtp` ile bu tarayıcıda oturum açılır.
6. Kullanıcı `/login`'e gider: yönetici veya geliştirici hesabıysa Buluşuruz'un kendi **iki adımlı doğrulama** adımı yine istenir (AAL2 kuralı değişmedi), değilse rolünün ana sayfasına yönlenir. Pasif (devre dışı) hesap ArjenHub ile giremez.

## Kurulum

1. **ArjenHub uygulamasında:** Websites → özel site ekle.
   - Redirect URI'ler: `https://<site-alan-adı>/auth/arjenhub` ve yerel deneme için `http://localhost:3000/auth/arjenhub`
   - Kapsamlar: `profile.name`, `profile.email`
   - Client ID'yi kopyala. Gizli (confidential) istemci seçtiysen secret'ı da al.
2. **Ortam değişkenleri** (`.env.local` ve Vercel):

   | Değişken | Değer |
   | --- | --- |
   | `NEXT_PUBLIC_ARJENHUB_SSO_URL` | `https://<arjenhub-proje>.supabase.co/functions/v1/sso` |
   | `NEXT_PUBLIC_ARJENHUB_CLIENT_ID` | ArjenHub'daki Client ID |
   | `ARJENHUB_CLIENT_SECRET` | Yalnızca gizli istemcide; asla `NEXT_PUBLIC_` ile değil |
   | `ARJENHUB_ALLOWED_EMAILS` | ArjenHub hesabının e-postası (Buluşuruz'da da aynı e-postayla hesap olmalı) |

   `NEXT_PUBLIC_` değişkenleri build sırasında okunur; değiştirince yeniden deploy et.
3. `SUPABASE_SERVICE_ROLE_KEY` zaten tanımlı olmalı (oturumu açmak için sunucuda kullanılır).

Dört değişkenden biri eksikse düğme görünmez ve `/api/auth/arjenhub/*` 404 döner.

## Güvenlik notları

- PKCE doğrulayıcısı yalnızca httpOnly çerezde durur; tarayıcı JS'i ve ArjenHub kapı betiği göremez.
- State karşılaştırması sabit sürelidir; kod tek kullanımlıktır (ArjenHub `/token` sonrası siler).
- Hesap yoksa, e-posta listede değilse veya eşleşmezse hep aynı yanıt döner (`arjenhub-account`).
- ArjenHub girişi Buluşuruz'un yönetici TOTP adımını atlamaz.
- CSP (şimdilik report-only) ArjenHub SSO kaynağını `script-src`, `img-src` ve `connect-src`'ye ekler.

## Dosyalar

- `src/lib/auth/arjenhub.ts`: yapılandırma, PKCE, çerez, kod değişimi
- `src/app/api/auth/arjenhub/start/route.ts`, `src/app/api/auth/arjenhub/complete/route.ts`
- `src/app/auth/arjenhub/page.tsx`: dönüş ve kapı sayfası
- `src/components/auth/ArjenHubSignInButton.tsx`: düğme ve "veya" ayırıcısı
- `tests/auth/arjenhub.test.ts`
