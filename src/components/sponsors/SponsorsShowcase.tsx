import type { ReactNode } from 'react';
import {
  FiArrowRight,
  FiArrowUpRight,
  FiAward,
  FiEye,
  FiHeart,
  FiMail,
  FiMapPin,
  FiUsers,
} from 'react-icons/fi';
import type { StoredSponsor } from '@/lib/sponsors/sponsors-store';

const CONTACT_URL = 'https://arjenofficial.com';

const BENEFITS = [
  {
    icon: FiEye,
    title: 'Görünürlük',
    text: 'Markanız bu sayfada ve etkinlik tanıtımlarında öğrencilerle buluşur.',
  },
  {
    icon: FiUsers,
    title: 'Öğrenci topluluğu',
    text: 'Kastamonu Üniversitesi öğrencileriyle doğrudan ve anlamlı bir bağ kurarsınız.',
  },
  {
    icon: FiMapPin,
    title: 'Yerel etki',
    text: 'Bölgenin turizmine, kültürüne ve gençlerine katkı sunan bir marka olursunuz.',
  },
];

function initial(name: string) {
  return name.slice(0, 1).toLocaleUpperCase('tr');
}

function SponsorLogo({
  sponsor,
  className = '',
  fallbackClassName = 'h-16 w-16 text-2xl',
}: {
  sponsor: StoredSponsor;
  className?: string;
  fallbackClassName?: string;
}) {
  if (sponsor.logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={sponsor.logoUrl}
        alt={`${sponsor.name} logosu`}
        className={`object-contain ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`flex items-center justify-center rounded-full bg-[#0E1548] font-semibold text-white ${fallbackClassName}`}
    >
      {initial(sponsor.name)}
    </span>
  );
}

function SponsorTag({ children, tone = 'light' }: { children: ReactNode; tone?: 'light' | 'dark' }) {
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        tone === 'dark' ? 'bg-white/10 text-blue-100 ring-1 ring-white/15' : 'bg-[#e8f0ff] text-[#2D6AF6]'
      }`}
    >
      {children}
    </span>
  );
}

function WebsiteLink({ url, className }: { url: string; className: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className={className}>
      Web sitesini ziyaret et
      <FiArrowUpRight className="h-4 w-4 transition group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5" aria-hidden />
    </a>
  );
}

function SectionHeading({
  eyebrow,
  title,
  text,
  icon: Icon,
}: {
  eyebrow: string;
  title: string;
  text?: string;
  icon: typeof FiHeart;
}) {
  return (
    <div className="max-w-2xl">
      <span className="inline-flex items-center gap-2 rounded-full bg-[#e8f0ff] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2D6AF6]">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {eyebrow}
      </span>
      <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#0E1548] sm:text-3xl">{title}</h2>
      {text ? <p className="mt-2 text-sm leading-6 text-slate-600 sm:text-base">{text}</p> : null}
    </div>
  );
}

function Hero({ sponsors }: { sponsors: StoredSponsor[] }) {
  const areas = new Set(sponsors.map((row) => row.blurb).filter(Boolean)).size;
  const mosaic = sponsors.slice(0, 4);

  return (
    <section className="relative overflow-hidden px-4 pb-14 pt-[calc(var(--home-chrome-h,4.5rem)+2.5rem)] sm:px-6 sm:pb-20 lg:px-8">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-gradient-to-b from-[#f4f9ff] via-white to-white" />
        <div className="absolute -top-24 left-1/4 h-72 w-72 -translate-x-1/2 rounded-full bg-blue-100/60 blur-3xl lg:h-[28rem] lg:w-[28rem]" />
        <div className="absolute right-0 top-1/4 hidden h-80 w-80 rounded-full bg-indigo-100/40 blur-3xl lg:block" />
      </div>

      <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)] lg:gap-16">
        <div className="text-center md:text-left">
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm ring-1 ring-slate-200/80">
            <FiHeart className="h-3.5 w-3.5 text-[#2D6AF6]" aria-hidden />
            Çözüm ortaklarımız
          </span>
          <h1 className="mt-4 text-balance text-[2rem] font-bold leading-[1.1] tracking-tight text-[#2D6AF6] sm:text-5xl">
            Etkinliklerimize güç katan{' '}
            <span className="text-slate-900">sponsorlarımız.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg md:mx-0">
            Ulaşımdan ikrama, her etkinliğin arkasında öğrenci deneyimini daha iyi hale getiren
            kurumlar var. Onlara teşekkür ediyoruz.
          </p>

          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row md:justify-start">
            <a
              href="#sponsorlar"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0E1548] px-6 py-3.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#152060]"
            >
              Sponsorları keşfet
              <FiArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <a
              href="#sponsor-ol"
              className="inline-flex items-center justify-center rounded-2xl bg-white px-6 py-3.5 text-sm font-medium text-[#0E1548] shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
            >
              Sponsor ol
            </a>
          </div>

          {sponsors.length > 0 ? (
            <dl className="mx-auto mt-9 grid max-w-sm grid-cols-2 gap-3 md:mx-0">
              <div className="rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200/80">
                <dt className="text-xs text-slate-500">Çözüm ortağı</dt>
                <dd className="mt-0.5 text-2xl font-bold text-[#0E1548]">{sponsors.length}</dd>
              </div>
              <div className="rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200/80">
                <dt className="text-xs text-slate-500">Destek alanı</dt>
                <dd className="mt-0.5 text-2xl font-bold text-[#0E1548]">{areas || sponsors.length}</dd>
              </div>
            </dl>
          ) : null}
        </div>

        {mosaic.length > 0 ? (
          <div className="relative mx-auto hidden w-full max-w-md md:block" aria-hidden>
            <div className="absolute -inset-4 rounded-[2.25rem] bg-gradient-to-br from-[#2D6AF6]/15 via-indigo-100/40 to-transparent blur-2xl" />
            <div className="relative grid grid-cols-2 gap-3 rounded-[2rem] bg-white/80 p-3 shadow-[0_24px_60px_rgba(14,21,72,0.12)] ring-1 ring-slate-200/80 backdrop-blur">
              {mosaic.map((sponsor, index) => (
                <div
                  key={sponsor.id}
                  className={`flex aspect-square items-center justify-center rounded-[1.4rem] p-5 ring-1 ring-slate-100 ${
                    index === 0 || index === 3 ? 'bg-gradient-to-br from-[#e8f0ff] to-white' : 'bg-white'
                  }`}
                >
                  <SponsorLogo sponsor={sponsor} className="h-full w-full max-w-[8.5rem]" />
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function FeaturedSponsor({ sponsor }: { sponsor: StoredSponsor }) {
  return (
    <article className="group relative overflow-hidden rounded-[2rem] bg-[#0E1548] text-white shadow-[0_24px_60px_rgba(14,21,72,0.22)]">
      <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#2D6AF6]/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-indigo-400/20 blur-3xl" />
      <div className="relative grid md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="m-3 flex min-h-[13rem] items-center justify-center rounded-[1.6rem] bg-white p-8 md:m-4">
          <SponsorLogo
            sponsor={sponsor}
            className="h-32 w-full max-w-[14rem] transition duration-500 group-hover:scale-105"
            fallbackClassName="h-24 w-24 text-4xl"
          />
        </div>
        <div className="flex flex-col justify-center px-6 pb-8 pt-4 md:px-10 md:py-10">
          <span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-blue-200">
            <FiAward className="h-3.5 w-3.5" aria-hidden />
            Öne çıkan çözüm ortağı
          </span>
          <h3 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{sponsor.name}</h3>
          {sponsor.blurb ? (
            <div className="mt-3">
              <SponsorTag tone="dark">{sponsor.blurb}</SponsorTag>
            </div>
          ) : null}
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-blue-100/85 sm:text-base">
            {sponsor.about ?? 'Bu sponsor öğrenci etkinliklerimize destek veriyor.'}
          </p>
          {sponsor.url ? (
            <WebsiteLink
              url={sponsor.url}
              className="group/link mt-6 inline-flex w-fit items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-[#0E1548] transition hover:bg-blue-50"
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}

function SponsorCard({ sponsor }: { sponsor: StoredSponsor }) {
  return (
    <li className="group flex h-full flex-col overflow-hidden rounded-[1.6rem] bg-white shadow-sm ring-1 ring-slate-200/80 transition duration-300 hover:-translate-y-1 hover:shadow-[0_22px_48px_rgba(14,21,72,0.12)] hover:ring-[#cfe0ff]">
      <div className="m-2 flex h-40 items-center justify-center rounded-[1.2rem] bg-gradient-to-br from-[#f4f9ff] via-white to-[#e8f0ff] p-6">
        <SponsorLogo
          sponsor={sponsor}
          className="h-full w-full max-w-[11rem] transition duration-500 group-hover:scale-105"
        />
      </div>
      <div className="flex flex-1 flex-col px-5 pb-5 pt-3">
        <h3 className="text-lg font-bold text-[#0E1548]">{sponsor.name}</h3>
        {sponsor.blurb ? (
          <div className="mt-2">
            <SponsorTag>{sponsor.blurb}</SponsorTag>
          </div>
        ) : null}
        <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">
          {sponsor.about ?? 'Bu sponsor öğrenci etkinliklerimize destek veriyor.'}
        </p>
        {sponsor.url ? (
          <WebsiteLink
            url={sponsor.url}
            className="group/link mt-5 inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[#2D6AF6] transition hover:text-[#0E1548]"
          />
        ) : null}
      </div>
    </li>
  );
}

function Benefits() {
  return (
    <section className="border-t border-slate-100 bg-gradient-to-b from-white via-[#f4f9ff] to-white px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          icon={FiAward}
          eyebrow="Neden sponsor olmalı?"
          title="Birlikte daha güçlü etkinlikler"
          text="Sponsorluk, öğrencilerin unutamayacağı deneyimlerin bir parçası olmanın en doğrudan yolu."
        />
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {BENEFITS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-[1.6rem] bg-white p-6 shadow-sm ring-1 ring-slate-200/80">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e8f0ff] text-[#2D6AF6]">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-base font-bold text-[#0E1548]">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function BecomeSponsor() {
  return (
    <section id="sponsor-ol" className="scroll-mt-28 px-4 pb-16 pt-4 sm:px-6 sm:pb-24 lg:px-8">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-[#0E1548] px-6 py-10 text-white shadow-[0_24px_60px_rgba(14,21,72,0.22)] sm:px-12 sm:py-14">
        <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-[#2D6AF6]/35 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 right-0 h-64 w-64 rounded-full bg-indigo-400/20 blur-3xl" />
        <div className="relative flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div className="flex max-w-xl items-start gap-4">
            <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-blue-200 ring-1 ring-white/15 sm:flex">
              <FiMail className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200">Birlikte üretelim</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Sponsor olmak ister misiniz?</h2>
              <p className="mt-2 text-sm leading-relaxed text-blue-100/80 sm:text-base">
                Bir sonraki etkinliğimize destek olmak ve iş birliği fırsatlarını konuşmak için
                bizimle iletişime geçin.
              </p>
            </div>
          </div>
          <a
            href={CONTACT_URL}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-semibold text-[#0E1548] shadow-sm transition hover:bg-blue-50"
          >
            İletişime geç
            <FiArrowUpRight className="h-4 w-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
}

export function SponsorsShowcase({ sponsors }: { sponsors: StoredSponsor[] }) {
  const [featured, ...rest] = sponsors;

  return (
    <>
      <Hero sponsors={sponsors} />

      <section id="sponsorlar" className="scroll-mt-28 px-4 pb-14 sm:px-6 sm:pb-20 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              icon={FiHeart}
              eyebrow="Birlikte güçlüyüz"
              title="Etkinliklerimize değer katanlar"
              text="Öğrenci deneyimini daha iyi hale getirmek için bize destek olan kurumlar."
            />
            {sponsors.length > 0 ? (
              <span className="inline-flex w-fit items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">
                {sponsors.length} sponsor
              </span>
            ) : null}
          </div>

          {featured ? (
            <div className="mt-8 space-y-6">
              <FeaturedSponsor sponsor={featured} />
              {rest.length > 0 ? (
                <ul
                  className={`grid gap-5 sm:grid-cols-2 ${
                    rest.length % 4 === 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
                  }`}
                >
                  {rest.map((sponsor) => (
                    <SponsorCard key={sponsor.id} sponsor={sponsor} />
                  ))}
                </ul>
              ) : null}
            </div>
          ) : (
            <div className="mt-8 rounded-[1.6rem] border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center">
              <p className="text-base font-semibold text-[#0E1548]">Henüz sponsor eklenmedi</p>
              <p className="mt-1 text-sm text-slate-500">
                İlk destekçimiz siz olabilirsiniz.{' '}
                <a href="#sponsor-ol" className="font-medium text-[#2D6AF6] hover:underline">
                  Sponsor olun
                </a>
              </p>
            </div>
          )}
        </div>
      </section>

      <Benefits />
      <BecomeSponsor />
    </>
  );
}
