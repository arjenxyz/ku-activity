import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { getSessionProfile } from '@/lib/auth/get-profile';
import { validateProfilePatch } from '@/lib/profile/validate';
import { createClient } from '@/utils/supabase/server';
import { dataErrorResponse } from '@/lib/data/errors';

function toClientProfile(row: {
  key?: string;
  id?: string;
  fullName?: string | null;
  full_name?: string | null;
  email?: string | null;
  studentNo?: string | null;
  student_no?: string | null;
  department?: string | null;
  classYear?: string | null;
  class_year?: string | null;
  phone?: string | null;
  role?: string | null;
}) {
  return {
    key: row.key ?? row.id ?? '',
    fullName: row.fullName ?? row.full_name ?? null,
    email: row.email ?? null,
    studentNo: row.studentNo ?? row.student_no ?? null,
    department: row.department ?? null,
    classYear: row.classYear ?? row.class_year ?? null,
    phone: row.phone ?? null,
    role: row.role ?? null,
  };
}

export async function GET() {
  const auth = await requireRole(['admin', 'staff', 'student']);
  if (!auth.ok) return auth.response;

  try {
    const profile = await getSessionProfile();
    if (!profile) return dataErrorResponse('NOT_FOUND', 'Profil bulunamadı');
    return NextResponse.json({
      profile: toClientProfile({
        id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
        student_no: profile.student_no,
        department: profile.department,
        class_year: profile.class_year,
        phone: (profile as { phone?: string | null }).phone ?? null,
        role: profile.role,
      }),
    });
  } catch (err) {
    return dataErrorResponse(err, 'Profil okunamadı');
  }
}

export async function PATCH(request: Request) {
  const auth = await requireRole(['student']);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Geçersiz istek gövdesi' }, { status: 400 });
  }

  const raw = (body ?? {}) as {
    firstName?: string;
    lastName?: string;
    fullName?: string;
    department?: string;
    classYear?: string;
    phone?: string;
    otherDepartment?: string;
  };

  const validated = validateProfilePatch(raw);
  if (!validated.ok) {
    return NextResponse.json(
      { error: validated.error, field: validated.field },
      { status: 400 }
    );
  }

  const { fullName, department, classYear, phone } = validated.data;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return dataErrorResponse('UNAUTHORIZED', 'Oturum gerekli');
    const { data, error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName,
        department,
        class_year: classYear,
        phone,
      })
      .eq('id', user.id)
      .select('id, full_name, email, student_no, department, class_year, phone, role')
      .maybeSingle();
    if (error) return dataErrorResponse(error, 'Güncellenemedi');
    if (!data) return dataErrorResponse('NOT_FOUND', 'Profil bulunamadı');
    return NextResponse.json({ profile: toClientProfile(data) });
  } catch (err) {
    return dataErrorResponse(err, 'Güncellenemedi');
  }
}
