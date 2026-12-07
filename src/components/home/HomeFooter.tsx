import Link from 'next/link';
import { BrandMark } from '@/components/brand/BrandMark';
import { APP_DISCLAIMER, APP_NAME } from '@/lib/brand';

export function HomeFooter() {
  return (
    <footer className="mt-auto px-5 pb-8 pt-6">
      <div className="mx-auto max-w-5xl rounded-[2rem] bg-white/70 px-6 py-6 shadow-soft backdrop-blur">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="font-display text-lg font-extrabold tracking-tight text-ink">{APP_NAME}</span>
          </Link>
          <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm font-medium text-ink-soft" aria-label="Site ve yasal bağlantılar">
            <Link href="/etkinlikler" className="hover:text-grape-600">Etkinlikler</Link>
            <Link href="/sponsorlar" className="hover:text-grape-600">Sponsorlar</Link>
            <Link href="/kvkk" className="hover:text-grape-600">KVKK</Link>
            <Link href="/gizlilik" className="hover:text-grape-600">Gizlilik</Link>
            <Link href="/kullanim-sartlari" className="hover:text-grape-600">Kullanım koşulları</Link>
            <Link href="/cerez" className="hover:text-grape-600">Çerezler</Link>
          </nav>
        </div>
        <div className="mt-5 flex flex-col items-center justify-between gap-2 border-t border-grape-100 pt-4 text-xs text-ink-muted sm:flex-row">
          <p>{APP_DISCLAIMER}</p>
          <p className="shrink-0">
            © 2026{' '}
            <a href="https://arjenofficial.com" target="_blank" rel="noreferrer" className="font-semibold text-ink-soft hover:text-grape-600">
              Arjen
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
