import Link from 'next/link';
import { FiArrowDown, FiArrowRight, FiCheck, FiPlus } from 'react-icons/fi';
import { BrandMark } from '@/components/brand/BrandMark';
import { HomeFooter } from '@/components/home/HomeFooter';
import { HomeHeader } from '@/components/home/HomeHeader';
import { RegistrationPreview } from '@/components/home/RegistrationPreview';
import { RotatingWord } from '@/components/home/RotatingWord';
import { homePathForRole } from '@/lib/auth/roles';
import { getSiteSession } from '@/lib/auth/get-site-session';
import {
  BalloonSticker,
  HeartSticker,
  PinSticker,
  SparkleSticker,
  TicketSticker,
} from '@/components/home/Stickers';
import { APP_NAME } from '@/lib/brand';

export const dynamic = 'force-dynamic';

const AVATARS = [
  { initials: 'AY', bg: 'bg-blush-300' },
  { initials: 'MK', bg: 'bg-grape-300' },
  { initials: 'ED', bg: 'bg-sun-300' },
  { initials: 'CB', bg: 'bg-mint-400' },
  { initials: 'ZT', bg: 'bg-grape-400' },
];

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

function Avatars({ className = '' }: { className?: string }) {
  return (
    <span className={`flex -space-x-2 ${className}`}>
      {AVATARS.map((a) => (
        <span
          key={a.initials}
          className={`flex h-9 w-9 items-center justify-center rounded-full ${a.bg} text-[11px] font-bold text-ink ring-[3px] ring-white`}
        >
          {a.initials}
        </span>
      ))}
    </span>
  );
}

function TicketMock() {
  return (
    <div className="relative mx-auto w-full max-w-[22rem]" aria-hidden>
      <div className="rounded-[2.6rem] bg-white p-2.5 shadow-card ring-1 ring-grape-100/70">
        <div className="overflow-hidden rounded-[2.1rem] bg-gradient-to-b from-sun-100/70 to-white p-5">
          <div className="ml-auto max-w-[80%] rounded-3xl rounded-br-lg bg-grape-600 px-4 py-2.5 text-sm text-white shadow-soft">
            Biletim nerede? 🙈
          </div>
          <div className="mt-3 max-w-[85%] rounded-3xl rounded-bl-lg bg-white px-4 py-2.5 text-sm text-ink-soft shadow-soft">
            Burada! Girişte görevliye göstermen yeterli.
          </div>
          <div className="mt-4 rounded-3xl bg-white p-4 shadow-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-grape-600">Giriş kartı</p>
                <p className="mt-0.5 font-display text-base font-bold text-ink">Tanışma pikniği</p>
                <p className="text-xs text-ink-muted">Cumartesi · 14:00</p>
              </div>
              <span className="rounded-full bg-mint-100 px-2.5 py-1 text-[10px] font-bold text-mint-600">Onaylı</span>
            </div>
            <div className="mx-auto mt-4 grid w-32 grid-cols-7 gap-1 rounded-2xl bg-grape-50 p-3">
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
      <div className="rounded-[2.6rem] bg-white p-2.5 shadow-card ring-1 ring-grape-100/70">
        <div className="overflow-hidden rounded-[2.1rem] bg-gradient-to-b from-mint-100/70 to-white p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-mint-600">Katılım ücreti</p>
          <p className="mt-1 font-display text-3xl font-extrabold text-ink">₺150</p>
          <div className="mt-4 space-y-2.5">
            {[
              { label: 'Kayıt alındı', done: true },
              { label: 'Dekont yüklendi', done: true },
              { label: 'Ekip onayı', done: false },
            ].map((row) => (
              <div key={row.label} className="flex items-center gap-3 rounded-2xl bg-white px-3.5 py-3 shadow-soft">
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
          <p className="mt-4 text-center text-xs text-ink-muted">Onaylandığında sana haber veririz 💌</p>
        </div>
      </div>
    </div>
  );
}

function FeatureRow({
  title,
  body,
  visual,
  sticker,
  reverse = false,
}: {
  title: string;
  body: string;
  visual: React.ReactNode;
  sticker: React.ReactNode;
  reverse?: boolean;
}) {
  return (
    <div className="mx-auto grid max-w-5xl items-center gap-10 md:grid-cols-2 md:gap-16">
      <div className={`relative ${reverse ? 'md:order-2' : ''}`}>
        {visual}
        <div className="bz-float pointer-events-none absolute -top-6 right-2 h-20 w-20 sm:right-8" style={{ ['--r' as string]: '12deg' }}>
          {sticker}
        </div>
      </div>
      <div className={`text-center md:text-left ${reverse ? 'md:order-1' : ''}`}>
        <h2 className="bz-heading text-[1.9rem] sm:text-[2.2rem]">{title}</h2>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-ink-soft md:mx-0">{body}</p>
      </div>
    </div>
  );
}

export default async function HomePage() {
  const session = await getSiteSession();
  const signedInDestination = session
    ? session.role === 'student'
      ? '/kayitlarim'
      : homePathForRole(session.role)
    : null;

  return (
    <div className="bz-canvas flex min-h-[100dvh] flex-col text-ink">
      <HomeHeader
        initialSession={
          session
            ? { role: session.role, name: session.name, demo: session.demo }
            : null
        }
      />

      <main className="flex flex-1 flex-col">
        {/* Hero */}
        <section className="relative flex min-h-[100dvh] flex-col items-center justify-center px-5 pb-24 pt-[calc(var(--home-chrome-h,4.5rem)+2rem)] text-center">
          <div className="bz-reveal flex items-center gap-3">
            <BrandMark size="lg" className="!h-14 !w-14 sm:!h-16 sm:!w-16" />
            <span className="font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">{APP_NAME}</span>
          </div>

          <h1 className="bz-heading bz-reveal mt-7 max-w-3xl text-balance text-[2.1rem] sm:text-5xl lg:text-[3.6rem]" style={{ animationDelay: '80ms' }}>
            Etkinliklere{' '}
            <span className="inline-flex h-[1em] w-[0.85em] translate-y-[0.12em] align-baseline">
              <BalloonSticker className="h-full w-full" />
            </span>{' '}
            <RotatingWord words={['kolayca', 'keyifle', 'hızlıca', 'birlikte']} className="text-grape-600" />
            <br className="hidden sm:block" /> katıl, anı biriktir.
          </h1>

          <p className="bz-reveal mt-6 text-sm font-medium text-ink-muted" style={{ animationDelay: '160ms' }}>
            Gezi, tanışma, atölye… hepsi tek yerde.
          </p>

          <div className="bz-reveal mt-4 flex w-full flex-col items-center gap-3" style={{ animationDelay: '220ms' }}>
            <Link href="/etkinlikler" className="bz-btn w-full max-w-sm text-base">
              Etkinlikleri keşfet
              <FiArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            {signedInDestination ? (
              <Link href={signedInDestination} className="bz-chip transition hover:-translate-y-px">
                <Avatars className="hidden sm:flex" />
                <span className="sm:pl-1">
                  {session?.role === 'student' ? 'Etkinliklerime git' : 'Panele git'}
                </span>
              </Link>
            ) : (
              <Link href="/login" className="bz-chip transition hover:-translate-y-px">
                <Avatars className="hidden sm:flex" />
                <span className="sm:pl-1">Zaten üye misin? Giriş yap</span>
              </Link>
            )}
          </div>

          <a href="#nasil" className="bz-btn-ghost absolute bottom-8 left-1/2 -translate-x-1/2">
            Daha fazlası <FiArrowDown className="h-4 w-4" aria-hidden />
          </a>

          <SparkleSticker className="bz-float pointer-events-none absolute left-[8%] top-[28%] hidden h-8 w-8 sm:block" />
          <HeartSticker className="bz-float pointer-events-none absolute right-[9%] top-[60%] hidden h-14 w-14 sm:block" />
        </section>

        {/* Sosyal kanıt şeridi */}
        <section className="px-5">
          <div className="mx-auto flex max-w-fit flex-col items-center gap-3 rounded-[1.75rem] bg-white px-5 py-3 text-center shadow-soft sm:flex-row sm:rounded-full sm:text-left">
            <Avatars />
            <p className="text-sm font-semibold text-ink-soft">
              Kulüpler, topluluklar ve arkadaş grupları için{' '}
              <span className="bz-squiggle text-grape-600">sevgiyle</span> yapıldı
            </p>
          </div>
        </section>

        {/* Nasıl çalışır */}
        <section id="nasil" className="scroll-mt-24 space-y-24 px-5 py-24 sm:space-y-32 sm:py-32">
          <FeatureRow
            title="Etkinliği seç, iki dokunuşta yerini kap."
            body="Tarih, yer, kontenjan ve ücret tek bakışta. Beğendiğin etkinliğe dokun, bilgilerini onayla, kaydın tamam. Form doldurmakla vakit kaybetme."
            visual={<RegistrationPreview />}
            sticker={<PinSticker className="h-full w-full" />}
          />
          <FeatureRow
            reverse
            title="Biletin her zaman cebinde."
            body="Kaydın onaylandığı anda kişisel QR giriş kartın hazır. Etkinlik günü kapıda göster, sıra beklemeden içeri geç."
            visual={<TicketMock />}
            sticker={<TicketSticker className="h-full w-full" />}
          />
          <FeatureRow
            title="Ödemeler şeffaf, süreç sakin."
            body="Ücretli etkinliklerde tutarı baştan görürsün. Dekontunu yükle, ekip onaylasın; her adımı buradan takip et."
            visual={<PaymentMock />}
            sticker={<HeartSticker className="h-full w-full" />}
          />
        </section>

        {/* SSS */}
        <section className="px-5 pb-24">
          <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1fr_1.3fr] md:gap-14">
            <div className="text-center md:text-left">
              <BalloonSticker className="mx-auto mb-4 h-14 w-12 md:mx-0" />
              <h2 className="bz-heading text-[1.9rem] sm:text-[2.2rem]">Merak edilenler.</h2>
              <p className="mt-3 text-base leading-relaxed text-ink-soft">
                Kayıt olmadan önce en çok sorulanlar. Başka bir sorun mu var? Etkinlik sayfasındaki iletişim
                bilgilerinden ekibe ulaşabilirsin.
              </p>
            </div>
            <div className="space-y-3">
              {FAQ.map((item) => (
                <details key={item.q} className="group rounded-3xl bg-white px-5 py-4 shadow-soft open:shadow-card">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blush-100 text-blush-400 transition group-open:rotate-45">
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
        <section className="px-5 pb-20 text-center">
          <h2 className="bz-heading text-[2rem] sm:text-[2.6rem]">Bir sonraki buluşmada görüşürüz?</h2>
          <p className="mt-3 text-sm font-medium text-ink-muted">Kayıt ücretsiz, bir dakikanı alır.</p>
          <div className="mt-6 flex flex-col items-center gap-3">
            <Link href="/etkinlikler" className="bz-btn w-full max-w-sm text-base">
              Etkinliklere göz at
              <FiArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link href="/sponsorlar" className="bz-chip transition hover:-translate-y-px">
              Destek olmak ister misin? Sponsorlar
            </Link>
          </div>
        </section>
      </main>

      <HomeFooter />
    </div>
  );
}
