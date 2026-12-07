import { HomeHeader } from '@/components/home/HomeHeader';
import { StudentProfileForm } from '@/components/profile/StudentProfileForm';
import { MfaSettings } from '@/components/profile/MfaSettings';
import { StaffProfileCard } from '@/components/profile/StaffProfileCard';
import { getSiteSession } from '@/lib/auth/get-site-session';
import { redirect } from 'next/navigation';

export default async function ProfilePage() {
  const session = await getSiteSession();
  if (!session) redirect('/login');

  const isStaff = session.role === 'staff';

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bz-canvas px-4 pb-12 pt-[calc(var(--home-chrome-h,4.5rem)+2rem)] text-ink sm:px-8">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-72 bg-[radial-gradient(ellipse_at_top,_rgba(110,86,248,0.12),_transparent_60%)]" />
      <HomeHeader />
      <div className="relative mx-auto w-full max-w-lg">
        {isStaff ? (
          <StaffProfileCard name={session.name} email={session.email} />
        ) : (
          <>
            <header className="text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6E56F8]">
                Hesabım
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">Profil</h1>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">
                Kayıt bilgilerin burada. İstediğin alanı güncelle — adım adım kilit yok.
              </p>
            </header>
            <div className="mt-8">
              <StudentProfileForm />
            </div>
          </>
        )}
        <div className="mt-6">
          <MfaSettings />
        </div>
      </div>
    </div>
  );
}
