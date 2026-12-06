import type { Metadata } from 'next';
import { HomeFooter } from '@/components/home/HomeFooter';
import { HomeHeader } from '@/components/home/HomeHeader';
import { SponsorsShowcase } from '@/components/sponsors/SponsorsShowcase';
import { listPublicSponsors } from '@/lib/sponsors/sponsors-store';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sponsorlar',
  description: 'Etkinliklerimize destek veren çözüm ortaklarımız.',
};

export default function SponsorsPage() {
  const sponsors = listPublicSponsors();

  return (
    <div className="bz-canvas flex min-h-[100dvh] flex-col text-ink">
      <HomeHeader />
      <main className="flex flex-1 flex-col">
        <SponsorsShowcase sponsors={sponsors} />
      </main>
      <HomeFooter />
    </div>
  );
}
