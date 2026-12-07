import type { Metadata } from 'next';
import { LegalDocument } from '@/components/legal/LegalDocument';
import { resolveLegalDoc } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'KVKK Aydınlatma Metni',
  description: "Kişisel verilerinin nasıl işlendiğine dair KVKK aydınlatma metni.",
};

export default function Page() {
  return <LegalDocument doc={resolveLegalDoc('aydinlatma')} />;
}
