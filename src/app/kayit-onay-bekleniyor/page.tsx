import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { PendingRegistration } from '@/components/auth/PendingRegistration';

export const dynamic = 'force-dynamic';

export default async function PendingApprovalPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('full_name, student_no, approval_code, registration_status, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (error || !profile) redirect('/login?auth=approval-status');
  if (profile.registration_status === 'approved' && profile.is_active) redirect('/');
  if (profile.registration_status !== 'pending' || !profile.approval_code) redirect('/login');

  return (
    <PendingRegistration
      fullName={profile.full_name ?? 'Kullanıcı'}
      studentNo={profile.student_no ?? ''}
      approvalCode={profile.approval_code}
    />
  );
}
