# ArjenHub ile giriş

Buluşuruz giriş sayfasında, e-posta/şifre formunun altında isteğe bağlı bir **"ArjenHub ile giriş yap"** düğmesi vardır. ArjenHub-Sign (OAuth 2.0 authorization code + PKCE) kullanır: kullanıcı ArjenHub kimlik kodunu girer, gerekirse telefonundan onaylar, paylaşılacak bilgileri onaylar ve Buluşuruz'a döner.

## Kurulum

1. ArjenHub uygulaması → **Websites** → yeni site:
   - Ad: `Buluşuruz`
   - Dönüş adresi (redirect URI): `<NEXT_PUBLIC_APP_URL>/auth/arjenhub` (yerelde `http://localhost:3000/auth/arjenhub`)
   - Kapsamlar: `profile.name`, `profile.email`
2. Vercel / `.env.local`:
   - `NEXT_PUBLIC_ARJENHUB_SSO_URL=https://<arjenhub-projesi>.supabase.co/functions/v1/sso`
   - `NEXT_PUBLIC_ARJENHUB_CLIENT_ID=ah_…`
   - `ARJENHUB_CLIENT_SECRET=` yalnızca site "confidential" kayıtlıysa (public + PKCE'de boş kalır).
3. ArjenHub `sso` Edge Function'ının `/userinfo` yanıtında `email_verified` alanı olan sürümü yayında olmalı. Eski sürümde bu alan yoktur ve Buluşuruz girişi güvenli tarafta kalıp reddeder.

## Akış

| Adım | Nerede | Ne olur |
| --- | --- | --- |
| 1 | `GET /api/auth/arjenhub/start` | `state` + PKCE `verifier` httpOnly çereze (`bz_ah_flow`, 10 dk), kullanıcı ArjenHub `/authorize`'a gider |
| 2 | `/auth/arjenhub#arjenhub_gate=1…` | SSO `*.supabase.co` HTML sunamadığı için geri yollar; sayfa yalnızca **bizim** client_id + redirect_uri'mize aitse kapıyı çizer |
| 3 | ArjenHub-Sign kapısı | Kod → (telefondan onay) → bilgi paylaşımı onayı |
| 4 | `/auth/arjenhub?code&state` | Sayfa kodu `POST /api/auth/arjenhub/callback`'e yollar |
| 5 | Sunucu | state kontrolü, token (PKCE), `/userinfo`, e-posta eşleştirme, Supabase oturumu |

## Kurallar

- **Yeni hesap açılmaz.** Kayıt formu (öğrenci no, bölüm, KVKK onayı) atlanmasın diye yalnızca daha önce kayıt olmuş hesaplar bağlanır. Eşleşme yoksa kullanıcıya "önce kayıt ol" denir.
- Eşleşme `profiles.email` ile bulunur ama karar **Supabase Auth'taki onaylı e-postayla** verilir (profil e-postası düzenlenebilir).
- ArjenHub e-postası `email_verified: true` değilse giriş reddedilir.
- Onay bekleyen (`approval_status = pending`) veya pasif hesaplar giremez.
- **Yönetici MFA'yı atlatamaz:** oturum AAL1 açılır, `/login` TOTP adımını gösterir. Geliştirici görünümü de AAL2 ister.
- Çerez tek kullanımlıktır; state uyuşmazsa ya da 10 dakika geçtiyse giriş reddedilir.

## CSP

`next.config.ts` CSP (şimdilik report-only) ArjenHub SSO origin'ini `script-src`, `connect-src` ve `img-src`'ye ekler. CSP zorunlu hale getirilirken kapı `document.write` ile satır içi script çalıştırdığı için `/auth/arjenhub` yoluna ayrı bir politika (nonce veya bu yola özel `'unsafe-inline'`) gerekir. Kalıcı çözüm: ArjenHub SSO'ya özel alan adı bağlayıp kapıyı doğrudan o alan adında açmak.
