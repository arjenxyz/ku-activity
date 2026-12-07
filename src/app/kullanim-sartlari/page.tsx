import type { Metadata } from 'next';
import { LegalDocument } from '@/components/legal/LegalDocument';
import { resolveLegalDoc } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Kullanım Koşulları',
  description: "Buluşuruz'u kullanma koşulları.",
};

export default function Page() {
  return <LegalDocument doc={resolveLegalDoc('kosullar')} />;
}
