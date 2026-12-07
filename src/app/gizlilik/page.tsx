import type { Metadata } from 'next';
import { LegalDocument } from '@/components/legal/LegalDocument';
import { resolveLegalDoc } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Gizlilik Politikası',
  description: "Verilerini nasıl topladığımız, koruduğumuz ve sildiğimiz.",
};

export default function Page() {
  return <LegalDocument doc={resolveLegalDoc('gizlilik')} />;
}
