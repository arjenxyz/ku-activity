import Link from 'next/link';
import { FiArrowRight, FiCalendar, FiCheck, FiCreditCard, FiPlus, FiSmartphone } from 'react-icons/fi';
import { BrandMark } from '@/components/brand/BrandMark';
import { HomeFooter } from '@/components/home/HomeFooter';
import { HomeHeader } from '@/components/home/HomeHeader';
import { RegistrationPreview } from '@/components/home/RegistrationPreview';
import { APP_NAME } from '@/lib/brand';

export const dynamic = 'force-dynamic';

const FAQ = [
  {
    q: 'Kayıt olmak ücretli mi?',
    a: 'Hesap açmak ve etkinliklere göz atmak tamamen ücretsiz. Bazı etkinliklerin katılım ücreti olabilir; bu durumda tutar, etkinlik sayfasında açıkça yazar.',
  },
  {
    q: 'QR biletimi nerede bulurum?',
    a: 'Kaydın onaylandığında biletin “Etkinliklerim” sayfasında hazır olur. Etkinlik günü görevliye göstermen yeterli.',
  },
  {
    q: 'Kaydımı iptal edebilir miyim?',
    a: 'Evet. Etkinliğin kayıt son tarihine kadar “Etkinliklerim” sayfasından kaydını iptal edebilirsin.',
  },
  {
    q: 'Ödeme dekontumu nasıl gönderirim?',
    a: 'Ücretli etkinliklerde kayıt sonrası dekontunu yüklemen yeterli. Ekip kontrol eder, onaylandığında sana haber veririz.',
  },
  {
    q: `${APP_NAME} resmî bir kurumla mı bağlantılı?`,
    a: `Hayır. ${APP_NAME} bağımsız, kişisel bir projedir. Herhangi bir üniversite, fakülte veya resmî kurumla bağlantısı yoktur.`,
  },
];

function TicketMock() {
  return (
    <div className="relative mx-auto w-full max-w-[22rem]" aria-hidden>
      <div className="rounded-[1.5rem] bg-white p-2 shadow-soft ring-1 ring-[#E3E6EA]">
        <div className="overflow-hidden rounded-[1.1rem] bg-canvas p-5">
          <div className="rounded-2xl bg-white p-4 ring-1 ring-[#E3E6EA]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-grape-600">Giriş kartı</p>
                <p className="mt-0.5 font-display text-base font-bold text-ink">Kariyer atölyesi</p>
                <p className="text-xs text-ink-muted">Cumartesi · 14:00</p>
              </div>
              <span className="rounded-full bg-mint-100 px-2.5 py-1 text-[10px] font-bold text-mint-600">Onaylı</span>
            </div>
            <div className="mx-auto mt-4 grid w-32 grid-cols-7 gap-1 rounded-xl bg-canvas p-3">
              {Array.from({ length: 49 }).map((_, i) => (
                <span
                  key={i}
                  className={`aspect-square rounded-[3px] ${
                    [0, 1, 2, 7, 9, 14, 15, 16, 4, 5, 6, 11, 13, 18, 19, 20, 28, 29, 30, 35, 37, 42, 43, 44, 24, 26, 32, 38, 40, 46, 22, 33].includes(i)
                      ? 'bg-ink'
                      : 'bg-transparent'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PaymentMock() {
  return (
    <div className="relative mx-auto w-full max-w-[22rem]" aria-hidden>
      <div className="rounded-[1.5rem] bg-white p-2 shadow-soft ring-1 ring-[#E3E6EA]">
        <div className="overflow-hidden rounded-[1.1rem] bg-canvas p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-mint-600">Katılım ücreti</p>
          <p className="mt-1 font-display text-3xl font-extrabold text-ink">₺150</p>
          <div className="mt-4 space-y-2.5">
            {[
              { label: 'Kayıt alındı', done: true },
              { label: 'Dekont yüklendi', done: true },
              { label: 'Ekip onayı', done: false },
            ].map((row) => (
              <div key={row.label} className="flex items-center gap-3 rounded-xl bg-white px-3.5 py-3 ring-1 ring-[#E3E6EA]">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full ${
                    row.done ? 'bg-mint-400 text-white' : 'bg-grape-50 text-grape-400'
                  }`}
                >
                  <FiCheck className="h-3.5 w-3.5" />
                </span>
                <span className="text-sm font-medium text-ink-soft">{row.label}</span>
                <span className="ml-auto text-xs text-ink-muted">{row.done ? 'Tamam' : 'Sırada'}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-xs text-ink-muted">Onaylandığında e-posta ile haber veririz.</p>
        </div>
      </div>
    </div>
  );
}

function FeatureRow({
  title,
  body,
  visual,
  reverse = false,
}: {
  title: string;
  body: string;
  visual: React.ReactNode;
  reverse?: boolean;
}) {
  return (
    <div className="mx-auto grid max-w-5xl items-center gap-10 md:grid-cols-2 md:gap-16">
      <div className={reverse ? 'md:order-2' : ''}>{visual}</div>
      <div className={`text-center md:text-left ${reverse ? 'md:order-1' : ''}`}>
        <h2 className="bz-heading text-[1.75rem] sm:text-[2rem]">{title}</h2>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-ink-soft md:mx-0">{body}</p>
      </div>
    </div>
  );
}

const HIGHLIGHTS = [
  { icon: FiCalendar, title: 'Kayıt', body: 'Tarih, yer, kontenjan ve ücret tek sayfada.' },
  { icon: FiSmartphone, title: 'QR giriş', body: 'Onaylanan kayda kişisel giriş kartı.' },
  { icon: FiCreditCard, title: 'Ödeme takibi', body: 'Dekont yükle, onay adımlarını izle.' },
];

export default function HomePage() {
  return (
    <div className="bz-canvas flex min-h-[100dvh] flex-col text-ink">
      <HomeHeader />

      <main className="flex flex-1 flex-col">
        {/* Hero */}
        <section className="px-5 pb-20 pt-[calc(var(--home-chrome-h,4.5rem)+4rem)] sm:pb-28">
          <div className="mx-auto max-w-3xl text-center">
            <div className="bz-reveal inline-flex items-center gap-2.5">
              <BrandMark size="md" className="!h-9 !w-9" />
              <span className="font-display text-lg font-bold tracking-tight text-ink">{APP_NAME}</span>
            </div>

            <h1 className="bz-heading bz-reveal mt-8 text-balance text-[2.2rem] sm:text-5xl lg:text-[3.4rem]" style={{ animationDelay: '60ms' }}>
              Topluluk etkinlikleri için kayıt, ödeme ve giriş tek yerde.
            </h1>

            <p className="bz-reveal mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg" style={{ animationDelay: '120ms' }}>
              Etkinliğe kaydol, ücretini öde, kapıda QR kodunla gir. Düzenleyen ekip de katılımcıları ve ödemeleri aynı panelden yönetir.
            </p>

            <div className="bz-reveal mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row" style={{ animationDelay: '180ms' }}>
              <Link href="/etkinlikler" className="bz-btn w-full text-base sm:w-auto">
                Etkinlikleri gör
                <FiArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/login" className="bz-btn-ghost w-full sm:w-auto">
                Giriş yap
              </Link>
            </div>
          </div>

          <ul className="mx-auto mt-16 grid max-w-4xl gap-3 sm:grid-cols-3">
            {HIGHLIGHTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="bz-card flex items-start gap-3 p-4 text-left">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-grape-50 text-grape-600">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{title}</span>
                  <span className="mt-0.5 block text-sm text-ink-muted">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Nasıl çalışır */}
        <section id="nasil" className="scroll-mt-24 space-y-20 border-t border-[#E3E6EA] bg-white px-5 py-20 sm:space-y-28 sm:py-28">
          <FeatureRow
            title="Etkinliği seç, kaydını tamamla."
            body="Tarih, yer, kontenjan ve ücret tek bakışta. Bilgilerini onayla, kaydın alınsın. Uzun formlar yok."
            visual={<RegistrationPreview />}
          />
          <FeatureRow
            reverse
            title="Giriş kartın telefonunda."
            body="Kaydın onaylandığında kişisel QR giriş kartın hazır olur. Etkinlik günü kapıda göstermen yeterli."
            visual={<TicketMock />}
          />
          <FeatureRow
            title="Ödemeler şeffaf."
            body="Ücretli etkinliklerde tutarı baştan görürsün. Dekontunu yükle, ekip onaylasın; her adımı buradan takip et."
            visual={<PaymentMock />}
          />
        </section>

        {/* SSS */}
        <section className="px-5 py-20 sm:py-24">
          <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1fr_1.3fr] md:gap-14">
            <div className="text-center md:text-left">
              <h2 className="bz-heading text-[1.75rem] sm:text-[2rem]">Sık sorulan sorular</h2>
              <p className="mt-3 text-base leading-relaxed text-ink-soft">
                Başka bir sorun varsa etkinlik sayfasındaki iletişim bilgilerinden ekibe ulaşabilirsin.
              </p>
            </div>
            <div className="space-y-2">
              {FAQ.map((item) => (
                <details key={item.q} className="group rounded-xl bg-white px-5 py-4 ring-1 ring-[#E3E6EA]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-canvas text-ink-muted transition group-open:rotate-45">
                      <FiPlus className="h-4 w-4" aria-hidden />
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-ink-soft">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Son çağrı */}
        <section className="px-5 pb-20">
          <div className="bz-card mx-auto flex max-w-5xl flex-col items-center gap-5 px-6 py-10 text-center sm:flex-row sm:justify-between sm:text-left">
            <div>
              <h2 className="bz-heading text-[1.5rem] sm:text-[1.75rem]">Yaklaşan etkinliklere göz at</h2>
              <p className="mt-1.5 text-sm text-ink-muted">Hesap açmak ücretsiz.</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link href="/etkinlikler" className="bz-btn">
                Etkinlikler
                <FiArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/sponsorlar" className="bz-btn-ghost">
                Sponsorlar
              </Link>
            </div>
          </div>
        </section>
      </main>

      <HomeFooter />
    </div>
  );
}
