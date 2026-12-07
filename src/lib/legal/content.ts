/**
 * Yasal metinlerin içeriği (Aydınlatma Metni, Gizlilik Politikası, Kullanım Koşulları, Çerez Politikası).
 *
 * Kaynak: "Buluşuruz: KVKK, Gizlilik ve Hukuki Metinler (Taslak)" dokümanı, sürüm 2026-12-06.
 * Metni değiştirirsen `LEGAL_VERSION` değerini (src/lib/legal/version.ts) de güncelle; kayıt sırasında
 * kullanıcının okuduğu sürüm bu değerle kaydedilir.
 *
 * Satır içi biçim: `**kalın**`, `` `kod` ``, `[yer tutucu]`. Köşeli parantezli her ifade doldurulması
 * veya doğrulanması gereken bir bilgidir; sayfada vurgulu gösterilir ve sayfanın başında "taslak"
 * uyarısı çıkar. Sık geçen yer tutucular (ad, adres, e-posta, il, tarih) src/lib/legal/facts.ts
 * dosyasından otomatik doldurulur.
 */
import type { LegalDoc, LegalDocKey } from './types';

export const LEGAL_DOCS: Record<LegalDocKey, LegalDoc> = 
{
  "aydinlatma": {
    "slug": "aydinlatma",
    "title": "Kişisel Verilerin İşlenmesine İlişkin Aydınlatma Metni",
    "path": "/kvkk",
    "intro": [
      {
        "t": "p",
        "text": "Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu'nun (\"KVKK\") 10. maddesi ve Aydınlatma Yükümlülüğünün Yerine Getirilmesinde Uyulacak Usul ve Esaslar Hakkında Tebliğ uyarınca, Buluşuruz web uygulamasını kullananları kişisel verilerinin nasıl işlendiği konusunda bilgilendirmek için hazırlanmıştır. Bu metin bir onay metni değildir; okuduğunuzu belirtmeniz yeterlidir."
      }
    ],
    "sections": [
      {
        "title": "Veri sorumlusu",
        "blocks": [
          {
            "t": "p",
            "text": "Buluşuruz bağımsız, kişisel bir projedir ve herhangi bir üniversite, fakülte veya resmî kurumla bağlantısı yoktur. Veri sorumlusu, uygulamayı geliştiren ve işleten gerçek kişidir:"
          },
          {
            "t": "ul",
            "items": [
              "Ad Soyad: [veri sorumlusunun adı soyadı]",
              "Adres: [tebligat adresi]",
              "E-posta: [kvkk başvuruları için e-posta adresi]",
              "KEP adresi: [varsa]",
              "Site: [site adresi]"
            ]
          },
          {
            "t": "p",
            "text": "Uygulamadaki yöneticiler (admin) ve görevliler (staff), verileri veri sorumlusunun talimatıyla ve yalnızca görevleri için gereken ölçüde görür. [Birden fazla bağımsız düzenleyicinin kendi etkinliklerini yönettiği yapıya (ORG-01) geçilirse, her düzenleyicinin ayrı veri sorumlusu olup olmayacağı bu metne eklenmelidir.]"
          }
        ]
      },
      {
        "title": "Hangi kişisel verileri işliyoruz?",
        "blocks": [
          {
            "t": "table",
            "head": [
              "Veri kategorisi",
              "Veriler",
              "Kimden"
            ],
            "rows": [
              [
                "Kimlik",
                "Ad, soyad",
                "Kayıt formu"
              ],
              [
                "İletişim",
                "E-posta adresi; telefon numarası (isteğe bağlı)",
                "Kayıt formu, profil"
              ],
              [
                "Topluluk / öğrenim bilgisi",
                "Öğrenci numarası, bölüm, sınıf",
                "Kayıt formu, profil"
              ],
              [
                "Hesap ve güvenlik",
                "Şifrenin geri döndürülemez özeti (şifrenin kendisi saklanmaz), hesap rolü, e-posta doğrulama ve giriş zamanları, yönetici hesaplarında iki adımlı doğrulama (TOTP) kaydı, oturum çerezleri",
                "Otomatik"
              ],
              [
                "Etkinlik kaydı",
                "Kayıt olduğunuz etkinlik, seçtiğiniz gün ve aktiviteler, ulaşım tercihi, yemek tercihi (standart / vejetaryen / istemiyorum), kayıt notunuz, kayıt numarası, kayıt durumu ve iptal zamanı",
                "Etkinlik kayıt formu"
              ],
              [
                "Giriş (check-in)",
                "QR geçiş kodunuzun özeti, el ile giriş kodu, hangi kontrol noktasından hangi görevli tarafından ne zaman okutulduğunuz",
                "Otomatik, görevli"
              ],
              [
                "Ödeme",
                "Ücret tutarı, ödenen tutar, ödeme yöntemi (havale / nakit), ödeme kodu, ödeme ve iade durumu, iade notu",
                "Sizden ve sistemden"
              ],
              [
                "Dekont",
                "Yüklediğiniz dekont dosyası ve dosya adı; dekonttan sunucumuzda okunan metin (ödeme kodu, tutar, IBAN, tarih ve dekonttaki diğer yazılar; dekontta gönderenin adı ve hesap bilgisi bulunabilir); inceleme sonucu ve notu",
                "Dekont yükleme"
              ],
              [
                "Nakit teslim",
                "Tek kullanımlık nakit teslim kodunun özeti, tutar, teslim eden ve teslim alan, zaman",
                "Otomatik, görevli"
              ],
              [
                "Ekip başvurusu",
                "Başvurduğunuz ilan, başvuru notunuz, başvuru durumu",
                "Ekip başvuru formu"
              ],
              [
                "Ekip sayfası (yalnızca ekip üyeleri)",
                "Ad, kullanıcı adı, görev unvanı, kısa tanıtım, fotoğraf",
                "Açık rızanızla"
              ],
              [
                "Bildirim",
                "E-posta dil tercihi, hatırlatma tercihleri, gönderilen e-postanın türü ve durumu, e-postanın geri dönmesi veya spam şikâyeti",
                "Profil, otomatik"
              ],
              [
                "Aydınlatma kaydı",
                "Hangi sürümü ne zaman okuduğunuz",
                "Kayıt formu"
              ],
              [
                "İşlem kayıtları",
                "Yönetici ve görevli işlemlerinin kim tarafından ne zaman yapıldığı",
                "Otomatik"
              ],
              [
                "Teknik kayıtlar",
                "IP adresi ve tarayıcı bilgisi (barındırma ve veritabanı sağlayıcılarının kısa süreli sistem kayıtlarında); hata raporları (kişisel veriler gönderilmeden önce silinir)",
                "Otomatik"
              ]
            ]
          },
          {
            "t": "p",
            "text": "**Özel nitelikli kişisel veri** (sağlık, din, etnik köken vb.) toplamayı amaçlamıyoruz. Kayıt notu alanına sağlık bilgisi (ör. alerji) yazmamanızı rica ederiz. [Alerji veya diyet bilgisinin gerçekten gerekli olduğu etkinlikler için Bölüm 5.2'deki açık rıza metni kullanılmalıdır.] T.C. kimlik numarası, doğum tarihi veya kart bilgisi toplanmaz."
          }
        ]
      },
      {
        "title": "Hangi amaçlarla ve hangi hukuki sebeplerle?",
        "blocks": [
          {
            "t": "table",
            "head": [
              "Amaç",
              "İlgili veriler",
              "Hukuki sebep (KVKK m.5/2)"
            ],
            "rows": [
              [
                "Hesabınızı oluşturmak, giriş yapmanızı sağlamak",
                "Kimlik, iletişim, hesap",
                "(c) Sözleşmenin kurulması ve ifası"
              ],
              [
                "Etkinliğe kaydınızı almak, kontenjanı ve lojistiği (ulaşım, yemek) planlamak",
                "Kimlik, topluluk bilgisi, etkinlik kaydı",
                "(c) Sözleşmenin ifası"
              ],
              [
                "Etkinlik girişinde kim olduğunuzu doğrulamak, katılımı kaydetmek",
                "Kimlik, öğrenci numarası, giriş kayıtları",
                "(c) Sözleşmenin ifası; (f) meşru menfaat"
              ],
              [
                "Ücreti tahsil etmek, dekontu kontrol etmek, nakit teslimi ve iadeyi yönetmek",
                "Ödeme, dekont, nakit teslim",
                "(c) Sözleşmenin ifası; (e) bir hakkın tesisi, kullanılması veya korunması; [(ç) hukuki yükümlülük: veri sorumlusunun vergi mükellefiyeti varsa]"
              ],
              [
                "Kayıt, ödeme, değişiklik, iptal ve hatırlatma e-postaları göndermek",
                "İletişim, bildirim",
                "(c) Sözleşmenin ifası; hatırlatmalar için (f) meşru menfaat (profilden kapatılabilir)"
              ],
              [
                "Etkinlik günü size ulaşabilmek",
                "Telefon (verdiyseniz)",
                "(f) Meşru menfaat"
              ],
              [
                "Gönüllü ekip başvurularını değerlendirmek",
                "Ekip başvurusu, kimlik, iletişim",
                "(c) Sözleşmenin kurulması öncesi adımlar; (f) meşru menfaat"
              ],
              [
                "Ekip üyelerini herkese açık ekip sayfasında tanıtmak",
                "Ekip sayfası verileri",
                "Açık rıza (m.5/1)"
              ],
              [
                "Hesap ve sistem güvenliğini sağlamak, kötüye kullanımı önlemek, hataları gidermek",
                "Hesap, işlem ve teknik kayıtlar",
                "(ç) Hukuki yükümlülük (KVKK m.12 veri güvenliği); (f) meşru menfaat"
              ],
              [
                "Aydınlatma yükümlülüğünü yerine getirdiğimizi ispatlamak, başvuru ve uyuşmazlıkları yönetmek",
                "Aydınlatma kaydı, işlem kayıtları",
                "(ç) Hukuki yükümlülük; (e) hakkın korunması"
              ]
            ]
          },
          {
            "t": "p",
            "text": "Ticari elektronik ileti (reklam, kampanya, bülten) **göndermiyoruz.** Gönderilen e-postaların tamamı kaydınız ve ödemenizle ilgili bilgilendirme iletileridir."
          }
        ]
      },
      {
        "title": "Verilerin toplanma yöntemi",
        "blocks": [
          {
            "t": "p",
            "text": "Veriler; kayıt, profil, etkinlik kayıt, dekont yükleme ve ekip başvuru formlarına girdiğiniz bilgilerle, etkinlik girişinde QR kodunuzun okutulmasıyla ve uygulamayı kullanırken otomatik olarak (çerezler, sistem ve hata kayıtları) elektronik ortamda toplanır. Dekont metni, yüklediğiniz dosyadan kendi sunucumuzda otomatik okunur; bu iş için dışarıya gönderilmez."
          }
        ]
      },
      {
        "title": "Verilerin aktarıldığı alıcılar",
        "blocks": [
          {
            "t": "p",
            "text": "Verileriniz satılmaz ve reklam amacıyla kimseyle paylaşılmaz. Yalnızca hizmeti çalıştırmak için kullandığımız aşağıdaki hizmet sağlayıcılara, veri işleyen sıfatıyla ve gerekli ölçüde aktarılır:"
          },
          {
            "t": "table",
            "head": [
              "Alıcı",
              "Ne için",
              "Verinin bulunduğu yer"
            ],
            "rows": [
              [
                "Supabase Inc.",
                "Veritabanı, kimlik doğrulama, dekont dosyalarının saklanması",
                "Frankfurt, Almanya (AB)"
              ],
              [
                "Vercel Inc.",
                "Uygulamanın barındırılması ve çalıştırılması",
                "[Fonksiyon bölgesi: doğrulanmalı; ayar yapılmazsa varsayılan bölge ABD'dir]"
              ],
              [
                "Resend (Plus Five Five, Inc.)",
                "İşlemsel e-postaların gönderilmesi",
                "İrlanda (AB, eu-west-1)"
              ],
              [
                "Functional Software, Inc. (Sentry)",
                "Hata izleme (kişisel veriler gönderilmeden önce temizlenir)",
                "[AB veri bölgesi: hesap açıldığında doğrulanmalı]"
              ],
              [
                "[Cloudflare, Inc. (Turnstile)]",
                "[Bot koruması: devreye alındığında]",
                "[ABD / küresel]"
              ]
            ]
          },
          {
            "t": "p",
            "text": "Ayrıca, kanunen yetkili kamu kurum ve kuruluşlarına ve mahkemelere, talep etmeleri hâlinde ve yalnızca kanunun gerektirdiği ölçüde aktarım yapılabilir."
          },
          {
            "t": "p",
            "text": "Etkinlikte görev alan yöneticiler ve görevliler, katılımcı listesini ve girişte gerekli bilgileri (ad, öğrenci numarası, kayıt ve ödeme durumu) görür; yöneticiler katılımcı listesini planlama için Excel/CSV olarak indirebilir."
          }
        ]
      },
      {
        "title": "Yurt dışına aktarım",
        "blocks": [
          {
            "t": "p",
            "text": "Yukarıdaki hizmet sağlayıcıların sunucuları ve/veya merkezleri Türkiye dışındadır (Almanya, İrlanda, ABD). Bu nedenle verileriniz yurt dışına aktarılmaktadır. Bu aktarım, KVKK'nın 9. maddesi uyarınca, Kişisel Verileri Koruma Kurulu'nun ilan ettiği **standart sözleşmeler** imzalanarak ve sözleşmeler imzadan itibaren beş iş günü içinde Kurul'a bildirilerek yapılır. [Bu adım henüz tamamlanmadı; Bölüm 6'daki açık soruya bakın. Tamamlanmadan bu cümle yayına alınmamalıdır.] Verilerin büyük kısmı Avrupa Birliği'ndeki sunucularda saklanır."
          }
        ]
      },
      {
        "title": "Saklama süreleri",
        "blocks": [
          {
            "t": "p",
            "text": "Verilerinizi işleme amacı için gereken süre kadar saklar, sonra siler veya anonim hâle getiririz. Ayrıntılı süreler Gizlilik Politikası'nın \"Saklama süreleri\" bölümündedir. Hesabınızı silmek istediğinizde, açık bir ödemeniz veya bitmemiş bir etkinlik kaydınız yoksa hesabınız 7 gün içinde silinir (planlı)."
          }
        ]
      },
      {
        "title": "Haklarınız (KVKK m.11)",
        "blocks": [
          {
            "t": "p",
            "text": "Veri sorumlusuna başvurarak:"
          },
          {
            "t": "ul",
            "items": [
              "Kişisel verilerinizin işlenip işlenmediğini öğrenme,",
              "İşlenmişse buna ilişkin bilgi talep etme,",
              "İşlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,",
              "Yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,",
              "Eksik veya yanlış işlenmişse düzeltilmesini isteme,",
              "KVKK m.7'deki şartlar çerçevesinde silinmesini veya yok edilmesini isteme,",
              "(5) ve (6) numaralı işlemlerin, verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme,",
              "Münhasıran otomatik sistemlerle analiz edilmesi suretiyle aleyhinize bir sonucun ortaya çıkmasına itiraz etme,",
              "Kanuna aykırı işleme sebebiyle zarara uğramanız hâlinde zararın giderilmesini talep etme"
            ]
          },
          {
            "t": "p",
            "text": "haklarına sahipsiniz."
          },
          {
            "t": "p",
            "text": "Dekontların otomatik okunması yalnızca ön kontroldür; bir ödemeyi reddetme kararı her zaman bir yönetici tarafından verilir."
          }
        ]
      },
      {
        "title": "Başvuru yolu",
        "blocks": [
          {
            "t": "p",
            "text": "Başvurunuzu, Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ'e uygun olarak:"
          },
          {
            "t": "ul",
            "items": [
              "Uygulamada kayıtlı e-posta adresinizden [kvkk başvuru e-postası] adresine,",
              "Islak imzalı dilekçeyle [tebligat adresi] adresine,",
              "KEP, güvenli elektronik imza veya mobil imza ile [KEP adresi, varsa] adresine"
            ]
          },
          {
            "t": "p",
            "text": "iletebilirsiniz. Başvurunuzda ad, soyad, imza (yazılı başvurularda), tebligat adresi veya e-posta adresi ve talep konusu bulunmalıdır. Başvurunuz en geç **30 gün** içinde ücretsiz sonuçlandırılır; işlem ayrıca bir maliyet gerektirirse Kurul'un belirlediği tarife uygulanabilir. Başvurunuz reddedilir, cevabı yetersiz bulursanız veya süresinde cevap verilmezse, cevabı öğrendiğiniz tarihten itibaren 30 gün ve her hâlde başvuru tarihinden itibaren 60 gün içinde Kişisel Verileri Koruma Kurulu'na şikâyette bulunabilirsiniz."
          },
          {
            "t": "p",
            "text": "Profil sayfanızdan bilgilerinizi düzeltebilir, e-posta tercihlerinizi değiştirebilirsiniz. Verilerinizi indirme ve hesabınızı silme işlemleri de profil sayfasından yapılabilecektir (planlı)."
          }
        ]
      }
    ]
  },
  "gizlilik": {
    "slug": "gizlilik",
    "title": "Gizlilik Politikası",
    "path": "/gizlilik",
    "intro": [
      {
        "t": "p",
        "text": "Buluşuruz, topluluk etkinliklerine kayıt olmanı, ücretini ödemeni ve etkinlik günü QR kodunla giriş yapmanı sağlayan bağımsız bir uygulamadır. Bu politika, verilerini nasıl topladığımızı, kullandığımızı, koruduğumuzu ve ne zaman sildiğimizi sade bir dille anlatır. Hukuki ayrıntılar (veri sorumlusu, hukuki sebepler, KVKK m.11 hakları ve başvuru yolu) ayrı bir belge olan **Aydınlatma Metni**'ndedir; iki metin birlikte okunmalıdır."
      }
    ],
    "sections": [
      {
        "title": "Kısaca",
        "blocks": [
          {
            "t": "ul",
            "items": [
              "Yalnızca etkinliği düzenlemek için gereken veriyi isteriz. Telefon isteğe bağlıdır.",
              "Verilerini satmayız, reklam için kullanmayız, reklam veya takip çerezi kullanmayız.",
              "Sana yalnızca kaydınla ve ödemenle ilgili e-posta göndeririz; hatırlatmaları profilinden kapatabilirsin.",
              "Verilerin ağırlıklı olarak Avrupa Birliği'ndeki sunucularda (Frankfurt, Almanya) saklanır.",
              "İşimiz bitince verilerini otomatik olarak siler veya anonimleştiririz (aşağıdaki tablo)."
            ]
          }
        ]
      },
      {
        "title": "Uygulamayı kullanırken ne oluyor?",
        "blocks": [
          {
            "t": "ul",
            "items": [
              "**Kayıt olduğunda** adını, soyadını, e-posta adresini, şifreni, öğrenci numaranı, bölümünü ve sınıfını, istersen telefonunu alırız. Şifren yalnızca geri döndürülemez bir özet olarak saklanır; biz dahil kimse göremez. E-posta adresini doğrulaman için bir bağlantı gönderilir.",
              "**Bir etkinliğe kaydolduğunda** seçtiğin gün ve aktiviteler, ulaşım ve yemek tercihin ve notun kaydedilir. Sana bir kayıt numarası ve QR geçiş kodu verilir.",
              "**Ücretli bir etkinlikte** havale ile ödersen dekontunu yüklersin. Dekontun kendi sunucumuzda otomatik okunur ve bir yönetici tarafından incelenir; onay veya ret kararını her zaman bir insan verir. Fotoğraf dekontların yeniden işlenir, içindeki konum ve cihaz bilgisi (EXIF) silinir. Elden ödemede tek kullanımlık bir QR kod üretilir ve görevli okuttuğunda ödeme kaydedilir. Kartla ödeme şu an kapalıdır; açılırsa bu politika önceden güncellenir ve kart bilgilerin bize hiç ulaşmaz, doğrudan ödeme kuruluşu tarafından işlenir.",
              "**Etkinlik günü** görevli QR kodunu okuttuğunda hangi kontrol noktasından ne zaman geçtiğin kaydedilir. QR kodun kendisi sistemde saklanmaz, yalnızca doğrulama için kullanılan özeti tutulur.",
              "**E-postalar:** kayıt onayı, ödeme durumu, etkinlikte saat veya yer değişikliği, iptal ve etkinlikten 24 saat ve 2 saat önce hatırlatma gönderebiliriz. Hatırlatmaları, değişiklik bildirimlerini ve e-posta dilini (Türkçe/İngilizce) E-posta Tercihleri sayfasından değiştirebilirsin. Bir e-posta geri dönerse veya spam olarak işaretlenirse o adrese gönderim otomatik olarak durdurulur.",
              "**Gönüllü ekibe başvurursan** başvurduğun ilan ve notun ekip yöneticilerince görülür. Ekip sayfasında adının ve fotoğrafının yer alması yalnızca açık rızanla olur ve rızanı istediğin zaman geri alabilirsin."
            ]
          }
        ]
      },
      {
        "title": "Verilerini kimler görür?",
        "blocks": [
          {
            "t": "table",
            "head": [
              "Kim",
              "Ne görür"
            ],
            "rows": [
              [
                "Sen",
                "Profilin, kayıtların, ödemelerin, dekontların, QR kodun"
              ],
              [
                "Görevliler (staff)",
                "Etkinlik girişinde kayıt ve ödeme durumun, adın, öğrenci numaran"
              ],
              [
                "Yöneticiler (admin)",
                "Katılımcı listesi, kayıt ve ödeme ayrıntıları, dekontlar, ekip başvuruları; listeyi Excel/CSV olarak indirebilir"
              ],
              [
                "Hizmet sağlayıcılar",
                "Aydınlatma Metni'nde sayılan barındırma, veritabanı, e-posta ve hata izleme hizmetleri, yalnızca hizmeti çalıştırmak için"
              ],
              [
                "Kamu kurumları",
                "Yalnızca kanunen zorunlu olduğunda"
              ]
            ]
          },
          {
            "t": "p",
            "text": "Dekont dosyaları herkese kapalı bir depoda tutulur ve yalnızca sen ve yöneticiler, 60 saniye geçerli tek seferlik bir bağlantıyla açabilir. Veritabanı satır düzeyinde erişim kurallarıyla korunur: her öğrenci yalnızca kendi kaydını görebilir."
          }
        ]
      },
      {
        "title": "Saklama süreleri",
        "blocks": [
          {
            "t": "table",
            "head": [
              "Veri",
              "Ne kadar saklanır",
              "Sonra"
            ],
            "rows": [
              [
                "Hesap ve profil",
                "Hesabın açık olduğu sürece",
                "Silme talebinden 7 gün sonra anonimleştirilir (planlı)"
              ],
              [
                "E-postasını doğrulamamış kayıtlar",
                "7 gün",
                "Silinir (planlı)"
              ],
              [
                "Uzun süre kullanılmayan hesaplar",
                "Son giriş ve son etkinlik kaydından itibaren 3 yıl",
                "Bir kez e-postayla uyarılır, 30 gün sonra anonimleştirilir (planlı)"
              ],
              [
                "Etkinlik kayıtları",
                "Hesabın açık olduğu sürece",
                "Hesap silinince adınla bağlantısı kaldırılır [ayrı bir süre belirlenmeli]"
              ],
              [
                "Dekont dosyaları",
                "Etkinliğin bitişinden itibaren 180 gün",
                "Silinir (planlı)"
              ],
              [
                "Ödeme kayıtları (tutar, tarih, yöntem, etkinlik)",
                "5 yıl",
                "Kişiyle bağlantısı kaldırılır, toplam tutarlar kalır (planlı) [süre, varsa vergi yükümlülüğüne göre doğrulanmalı]"
              ],
              [
                "Giriş (check-in) kayıtları ve nakit teslim kodları",
                "1 yıl",
                "Silinir (planlı)"
              ],
              [
                "Gönderilen e-postaların kayıtları",
                "90 gün",
                "Silinir (planlı)"
              ],
              [
                "Hız sınırı (kötüye kullanım önleme) kayıtları",
                "1 gün",
                "Silinir (planlı)"
              ],
              [
                "Yönetici ve görevli işlem kayıtları",
                "2 yıl",
                "Silinir (planlı)"
              ],
              [
                "Hata raporları (Sentry)",
                "30 gün",
                "Sağlayıcı tarafından silinir"
              ],
              [
                "Barındırma sistem kayıtları (Vercel)",
                "1 saat",
                "Sağlayıcı tarafından silinir"
              ],
              [
                "Veritabanı sistem kayıtları (Supabase)",
                "[sağlayıcının saklama süresi doğrulanmalı]",
                "Sağlayıcı tarafından silinir"
              ],
              [
                "E-posta gönderim kayıtları (Resend)",
                "[sağlayıcının saklama süresi doğrulanmalı]",
                "Sağlayıcı tarafından silinir"
              ],
              [
                "Yedekler",
                "[yedekleme kurulunca belirlenmeli; şifreli yedeklerin nerede ve ne kadar tutulacağı]",
                "Silinir"
              ],
              [
                "Aydınlatma okuma kaydı",
                "Hesap silindikten sonra [süre]",
                "Silinir"
              ]
            ]
          },
          {
            "t": "p",
            "text": "Bir uyuşmazlık veya resmî bir talep olduğunda ilgili veriler, bu süreç bitene kadar silinmeyebilir."
          }
        ]
      },
      {
        "title": "Verilerini nasıl koruyoruz?",
        "blocks": [
          {
            "t": "ul",
            "items": [
              "Tüm bağlantılar HTTPS ile şifrelenir; tarayıcıya sıkı güvenlik başlıkları gönderilir.",
              "Şifreler geri döndürülemez biçimde saklanır; kayıtta en az 10 karakterli, harf ve rakam içeren şifre istenir.",
              "Yönetici ve geliştirici hesapları iki adımlı doğrulama (TOTP) ile korunur.",
              "Veritabanında satır düzeyinde erişim kuralları vardır; roller (öğrenci, görevli, yönetici) yalnızca işleri için gereken veriyi görür.",
              "QR ve nakit teslim kodları veritabanında yalnızca özet olarak tutulur; nakit kodları tek kullanımlıktır ve süresi dolar.",
              "Dekontlar kapalı depoda tutulur, kısa süreli imzalı bağlantılarla açılır.",
              "Hata raporları gönderilmeden önce e-posta, telefon, IBAN, ad, öğrenci numarası, çerez ve IP adresi gibi bilgiler silinir; oturum kaydı (replay) ve performans izleme kapalıdır.",
              "Yönetici işlemleri kayıt altına alınır."
            ]
          },
          {
            "t": "p",
            "text": "Bir veri ihlali fark edersek, KVKK m.12/5 uyarınca Kişisel Verileri Koruma Kurulu'na en geç 72 saat içinde bildirir, etkilenen kişilere de makul en kısa sürede haber veririz."
          }
        ]
      },
      {
        "title": "Haklarını nasıl kullanırsın?",
        "blocks": [
          {
            "t": "ul",
            "items": [
              "Profil bilgilerini profil sayfasından düzeltebilirsin.",
              "E-posta tercihlerini E-posta Tercihleri sayfasından değiştirebilirsin.",
              "Verilerinin bir kopyasını indirmek ve hesabını silmek için profil sayfasındaki \"Verilerim\" bölümünü kullanabilirsin (planlı). Açık bir ödemen veya bitmemiş bir etkinlik kaydın varsa silme işlemi bunlar kapanınca yapılabilir.",
              "Diğer tüm talepler için Aydınlatma Metni'ndeki başvuru yolunu kullan."
            ]
          }
        ]
      },
      {
        "title": "Yaş sınırı",
        "blocks": [
          {
            "t": "p",
            "text": "[Buluşuruz 18 yaşını doldurmuş kişiler içindir. 18 yaşından küçükler için veli/vasi izni alınacaksa bu bölüm buna göre yeniden yazılmalıdır.]"
          }
        ]
      },
      {
        "title": "Bağlantılar",
        "blocks": [
          {
            "t": "p",
            "text": "Etkinlik, sponsor veya ekip sayfalarında başka sitelere bağlantılar bulunabilir. Bu sitelerin gizlilik uygulamalarından sorumlu değiliz."
          }
        ]
      },
      {
        "title": "Değişiklikler",
        "blocks": [
          {
            "t": "p",
            "text": "Bu politikayı değiştirdiğimizde sayfanın başındaki sürüm tarihini güncelleriz. Değişiklik önemliyse, giriş yaptığında bir kez gösterilen bir bildirimle (planlı) ve gerekirse e-postayla haber veririz."
          }
        ]
      },
      {
        "title": "İletişim",
        "blocks": [
          {
            "t": "p",
            "text": "Sorularını [iletişim e-postası] adresine gönderebilirsin."
          }
        ]
      }
    ]
  },
  "kosullar": {
    "slug": "kosullar",
    "title": "Kullanım Koşulları",
    "path": "/kullanim-sartlari",
    "intro": [
      {
        "t": "p",
        "text": "Bu koşullar, Buluşuruz web uygulamasını (\"Uygulama\") kullanımını düzenler. Hesap oluşturarak veya bir etkinliğe kaydolarak bu koşulları kabul etmiş olursun. Kabul etmiyorsan Uygulamayı kullanmamalısın."
      }
    ],
    "sections": [
      {
        "title": "Taraflar ve hizmet",
        "blocks": [
          {
            "t": "ul",
            "items": [
              "Uygulama, [veri sorumlusunun adı soyadı] (\"biz\") tarafından bağımsız, kişisel bir proje olarak işletilir. Herhangi bir üniversite, fakülte veya resmî kurumla bağlantısı yoktur; Uygulamadaki hiçbir içerik böyle bir kurumun görüşü veya onayı değildir.",
              "Uygulama; topluluk etkinliklerini listelemeyi, etkinliklere kaydı, ücret ödemesinin takibini, QR kodla girişi, e-posta bildirimlerini ve gönüllü ekip başvurularını sağlar.",
              "Uygulama ücretsizdir. Bazı etkinlikler katılım ücretlidir; bu ücret etkinliğin kendisi içindir."
            ]
          }
        ]
      },
      {
        "title": "Hesap",
        "blocks": [
          {
            "t": "ul",
            "items": [
              "Kayıtta verdiğin bilgilerin doğru ve güncel olması gerekir. Başkası adına veya sahte bilgiyle hesap açamazsın.",
              "Hesabını ve şifreni yalnızca sen kullanırsın; şifreni kimseyle paylaşma. Hesabının izinsiz kullanıldığını düşünürsen hemen şifreni değiştir ve bize yaz.",
              "[Uygulamayı 18 yaşını doldurmuş kişiler kullanabilir.]",
              "[Kayıt yalnızca belirli e-posta alan adlarıyla açıksa burada belirtilmeli.]"
            ]
          }
        ]
      },
      {
        "title": "Etkinliğe kayıt ve katılım",
        "blocks": [
          {
            "t": "ul",
            "items": [
              "Kayıt, kontenjan ve son kayıt tarihiyle sınırlıdır. Kontenjan dolduğunda kayıt alınmaz.",
              "Ücretli etkinliklerde kaydın, ödemen onaylanınca veya ücretin muaf tutulunca kesinleşir; QR geçiş kodun bu durumda açılır.",
              "QR geçiş kodun kişiseldir. Başkasına vermek, kopyalamak veya değiştirmek yasaktır; görevliler girişte kimliğini doğrulamak için adını ve öğrenci numaranı kontrol edebilir.",
              "Etkinliğin tarihi, saati, yeri veya programı değişebilir ya da etkinlik iptal edilebilir. Bu durumda kayıtlı katılımcılara e-postayla haber verilir.",
              "Etkinlik kurallarına ve görevlilerin talimatlarına uyman beklenir. Kurallara aykırı davranan bir katılımcının kaydı iptal edilebilir."
            ]
          }
        ]
      },
      {
        "title": "Ücretler, ödeme ve iade",
        "blocks": [
          {
            "t": "ul",
            "items": [
              "Ücret, etkinlik sayfasında baştan gösterilir. Ödeme, etkinlik sayfasında belirtilen IBAN'a havale/EFT ile veya görevliye elden teslimle yapılır. Kartla ödeme şu an kapalıdır.",
              "Havalede açıklamaya sana verilen ödeme kodunu yazman gerekir; kod yoksa eşleştirme gecikebilir. Yüklediğin dekont gerçek ve sana ait olmalıdır. Sahte veya değiştirilmiş dekont yüklemek hesabının kapatılmasına ve yasal işlem yapılmasına yol açabilir.",
              "Dekontlar bir yönetici tarafından incelenir. Reddedilen dekont yerine yenisini yükleyebilirsin.",
              "Elden ödemede, uygulamanın ürettiği tek kullanımlık QR kod görevliye okutulduğunda ödeme kaydedilir. QR'ı okutmadan para teslim etme.",
              "**İade:** [Etkinlik iptal edilirse ödenen ücret iade edilir. Katılımcı kaydını iptal ederse iade koşulları (son iade tarihi, kesinti) etkinlik sayfasında belirtilir. İadeler [X] iş günü içinde, ödemenin yapıldığı yönteme göre yapılır.] İade yapıldığında e-postayla bildirilir.",
              "[Ücretlerin kim adına toplandığı (veri sorumlusu, bir topluluk veya düzenleyici) ve faturalandırma/vergi durumu burada açıkça yazılmalıdır.]"
            ]
          }
        ]
      },
      {
        "title": "Yasak kullanımlar",
        "blocks": [
          {
            "t": "p",
            "text": "Uygulamayı kullanırken şunları yapamazsın:"
          },
          {
            "t": "ul",
            "items": [
              "Başkasının hesabına, verisine veya QR koduna erişmeye çalışmak,",
              "Uygulamanın güvenliğini test etmek, açık aramak veya aşmaya çalışmak (bir güvenlik açığı bulursan lütfen bize özel olarak bildir),",
              "Otomatik araçlarla toplu kayıt yapmak, kontenjanı bloke etmek, sistemi aşırı yüklemek,",
              "Formlara hakaret, ayrımcılık, başkasına ait kişisel veri veya hukuka aykırı içerik yazmak,",
              "Uygulamayı ticari amaçla kopyalamak veya yeniden satmak."
            ]
          }
        ]
      },
      {
        "title": "Hesabın askıya alınması ve kapatılması",
        "blocks": [
          {
            "t": "ul",
            "items": [
              "Bu koşulları ihlal edersen hesabını askıya alabilir veya kapatabiliriz; mümkünse önceden gerekçesini bildiririz.",
              "Hesabını istediğin zaman silebilirsin (planlı: profil sayfasından; o zamana kadar başvuru yoluyla). Açık bir ödemen veya bitmemiş bir etkinlik kaydın varsa silme bunlar kapanınca yapılır."
            ]
          }
        ]
      },
      {
        "title": "Fikrî haklar",
        "blocks": [
          {
            "t": "p",
            "text": "Uygulamanın adı, tasarımı ve yazılımı bize aittir. Etkinlik ve sponsor içeriklerindeki marka ve görseller sahiplerine aittir. Uygulamaya yazdığın notlar ve yüklediğin dosyalar sana aittir; bunları yalnızca hizmeti sunmak için kullanırız."
          }
        ]
      },
      {
        "title": "Sorumluluk",
        "blocks": [
          {
            "t": "ul",
            "items": [
              "Uygulamayı kesintisiz ve hatasız çalıştırmaya çalışırız, ancak bunu garanti edemeyiz. Bakım veya altyapı sağlayıcılarındaki sorunlar nedeniyle kısa kesintiler olabilir.",
              "Etkinliklerin içeriğinden, güvenliğinden ve yürütülmesinden [etkinliği düzenleyen kişi veya topluluk] sorumludur.",
              "Yürürlükteki mevzuatın izin verdiği ölçüde, kastımız veya ağır ihmalimiz olmadıkça Uygulamanın kullanımından doğan dolaylı zararlardan sorumlu değiliz. Bu hüküm, 6502 sayılı Tüketicinin Korunması Hakkında Kanun'dan doğan haklarını sınırlamaz."
            ]
          }
        ]
      },
      {
        "title": "Değişiklikler",
        "blocks": [
          {
            "t": "p",
            "text": "Bu koşulları değiştirebiliriz. Önemli değişiklikleri yürürlüğe girmeden önce Uygulamada veya e-postayla duyururuz. Değişiklikten sonra Uygulamayı kullanmaya devam etmen yeni koşulları kabul ettiğin anlamına gelir."
          }
        ]
      },
      {
        "title": "Uygulanacak hukuk ve uyuşmazlıklar",
        "blocks": [
          {
            "t": "p",
            "text": "Bu koşullar Türkiye Cumhuriyeti hukukuna tabidir. Uyuşmazlıklarda, tüketici sıfatıyla parasal sınırlar içinde Tüketici Hakem Heyetlerine, diğer durumlarda [il] mahkemeleri ve icra dairelerine başvurulabilir."
          }
        ]
      },
      {
        "title": "İletişim",
        "blocks": [
          {
            "t": "p",
            "text": "[iletişim e-postası] · [tebligat adresi]"
          }
        ]
      }
    ]
  },
  "cerez": {
    "slug": "cerez",
    "title": "Çerez Politikası",
    "path": "/cerez",
    "intro": [
      {
        "t": "p",
        "text": "Buluşuruz yalnızca uygulamanın çalışması için zorunlu çerezleri ve tarayıcı depolamasını kullanır. Reklam, analitik, sosyal medya veya üçüncü taraf takip çerezi kullanılmaz. Bu nedenle çerez onay penceresi gösterilmez; Kişisel Verileri Koruma Kurumu'nun Çerez Uygulamaları Hakkında Rehberi'ne göre kesinlikle gerekli çerezler için açık rıza aranmaz. Yazı tipleri de kendi sunucumuzdan yüklenir, bu yüzden sayfayı açtığında üçüncü bir siteye istek gitmez."
      }
    ],
    "sections": [
      {
        "title": "Kullandığımız çerezler ve depolama",
        "blocks": [
          {
            "t": "table",
            "head": [
              "Ad",
              "Tür",
              "Ne işe yarar",
              "Süre",
              "Kim kullanır"
            ],
            "rows": [
              [
                "`sb-[proje-kimliği]-auth-token` (büyükse `.0`, `.1` diye parçalanır)",
                "Birinci taraf çerez, zorunlu",
                "Giriş yaptığında oturumunu açık tutar",
                "[Supabase varsayılanı, doğrulanmalı]; çıkış yapınca silinir",
                "Giriş yapan herkes"
              ],
              [
                "`crewledger_locale`",
                "Birinci taraf çerez, işlevsel (senin seçimin)",
                "Seçtiğin dili (Türkçe/İngilizce) hatırlar",
                "1 yıl",
                "Dil seçen herkes"
              ],
              [
                "`bz_dev_role`",
                "Birinci taraf çerez, zorunlu, yalnızca sunucu okur",
                "Geliştiricinin panelleri hangi rolle görüntülediğini saklar",
                "30 gün",
                "Yalnızca geliştirici hesapları"
              ],
              [
                "`crewledger_locale`",
                "Tarayıcı depolaması (localStorage)",
                "Dil seçimini çerezle eşler",
                "Sen silene kadar",
                "Dil seçen herkes"
              ],
              [
                "`admin-live-guide-done`",
                "Tarayıcı depolaması (localStorage)",
                "Yönetici tanıtım rehberinin bir kez gösterildiğini hatırlar",
                "Sen silene kadar",
                "Yalnızca yöneticiler"
              ],
              [
                "`bz_cookie_notice`",
                "Tarayıcı depolaması (localStorage)",
                "Çerez bilgilendirme notunu kapattığını hatırlar, not tekrar gösterilmez",
                "Sen silene kadar",
                "Notu kapatan herkes"
              ],
              [
                "Service worker önbelleği (`ku-activity-v1`)",
                "Tarayıcı önbelleği",
                "Uygulamanın hızlı açılması ve telefona eklenebilmesi için herkese açık sayfa dosyalarını saklar. Profil, kayıt, QR, panel ve API yanıtları önbelleğe alınmaz",
                "Yeni sürüm gelene kadar",
                "Herkes"
              ]
            ]
          },
          {
            "t": "p",
            "text": "[Bot koruması (Cloudflare Turnstile) devreye alındığında, kayıt ve giriş formlarında Cloudflare'in güvenlik amaçlı işlediği teknik veriler bu tabloya eklenmelidir.]"
          }
        ]
      },
      {
        "title": "Çerezleri nasıl yönetebilirsin?",
        "blocks": [
          {
            "t": "p",
            "text": "Tarayıcı ayarlarından çerezleri ve site verilerini silebilir veya engelleyebilirsin. Oturum çerezini engellersen giriş yapamazsın; dil çerezini silersen dil tercihin sıfırlanır."
          }
        ]
      },
      {
        "title": "Değişiklikler",
        "blocks": [
          {
            "t": "p",
            "text": "Yeni bir çerez veya takip aracı eklenirse bu politika önceden güncellenir. Zorunlu olmayan bir çerez eklenirse, kullanılmadan önce açık rızan istenir."
          }
        ]
      }
    ]
  }
};
