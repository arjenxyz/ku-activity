import type { Metadata } from 'next';
import { LegalDocument } from '@/components/legal/LegalDocument';
import { resolveLegalDoc } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Çerez Politikası',
  description: "Yalnızca zorunlu çerezler; reklam veya takip çerezi yok.",
};

export default function Page() {
  return <LegalDocument doc={resolveLegalDoc('cerez')} />;
}
