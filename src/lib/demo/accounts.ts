import type { AppRole } from '@/lib/auth/roles';

/**
 * Demo düğmelerinin etiketleri ve eski bellek içi tohum verisinin kimlikleri.
 * Gerçek demo hesaplarının e-posta ve şifreleri sunucu ortamındadır (src/lib/demo/session.ts).
 */
export type DemoAccount = {
  email: string;
  role: AppRole;
  label: string;
  fullName: string;
};

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    email: 'admin@demo.local',
    role: 'admin',
    label: 'Admin',
    fullName: 'Demo Admin',
  },
  {
    email: 'staff@demo.local',
    role: 'staff',
    label: 'Görevli',
    fullName: 'Demo Görevli',
  },
  {
    email: 'ogrenci@demo.local',
    role: 'student',
    label: 'Öğrenci',
    fullName: 'Ayşe Yılmaz',
  },
];

export function findDemoAccountByRole(role: AppRole): DemoAccount | null {
  return DEMO_ACCOUNTS.find((account) => account.role === role) ?? null;
}
