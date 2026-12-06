import type { AppRole } from '@/lib/auth/roles';

/** Display data for the demo roles. Demo login sends only the role; there is no password. */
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

/** Session user id for a demo role. Never a Supabase uid. */
export function demoUserId(role: AppRole): string {
  return `demo-${role}`;
}
