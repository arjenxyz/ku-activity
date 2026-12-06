'use client';

import Link from 'next/link';

import { FormEvent, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { FiInfo, FiX } from 'react-icons/fi';
import { BrandMark } from '@/components/brand/BrandMark';
import { APP_NAME, APP_TAGLINE } from '@/lib/brand';
import { createClient } from '@/utils/supabase/client';
import { homePathForRole, isAppRole, type AppRole } from '@/lib/auth/roles';
import { DEMO_ACCOUNTS } from '@/lib/demo/accounts';
import { findSignup, findSignupByEmail, passwordOverride, savePasswordOverride, saveSignup, type LocalSignup } from '@/lib/demo/local-accounts';
import { isResetCode } from '@/lib/demo/reset-code';
import { inputClass, labelClass, linkButtonClass, primaryButtonClass } from '@/components/auth/authStyles';
import { ResetCodeField } from '@/components/auth/ResetCodeField';
import { btnSecondary, cardClass } from '@/components/ui/styles';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { classOptions, DEPARTMENT_CHOICES, OTHER_DEPARTMENT } from '@/lib/faculty';
import { FormSelect } from '@/components/auth/FormSelect';
import { toErrorLocale, userErrorMessage } from '@/lib/i18n/error-messages';
import { useLocale } from '@/lib/i18n/LocaleProvider';
import { PhoneField, type PhoneValue } from '@/components/auth/PhoneField';
import { PasswordField } from '@/components/auth/PasswordField';
import { checkPhone, DEFAULT_PHONE_COUNTRY, phoneProblemText } from '@/lib/phone';
import { emailProblem, nameProblem, newPasswordProblem, normalizeStudentNo, STUDENT_NO_MAX, studentNoProblem, tidyName } from '@/lib/auth/field-checks';

type FieldKey = 'firstName' | 'lastName' | 'studentNo' | 'phone' | 'email' | 'password' | 'confirm';

function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null;
  return <p id={id} className="mt-1 text-xs text-red-600" role="alert">{message}</p>;
}

type Panel = 'login' | 'register' | 'pending';

// Demo login UI is shown only when the build sets NEXT_PUBLIC_DEMO_MODE=true;
// the server also requires DEMO_MODE=true and DEMO_SESSION_SECRET.
const DEMO_UI_ENABLED = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

export default function LoginPage() {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [studentNo, setStudentNo] = useState('');
  const [phone, setPhone] = useState<PhoneValue>({ country: DEFAULT_PHONE_COUNTRY, national: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const { locale: siteLocale } = useLocale();
  const lang = toErrorLocale(siteLocale);
  const [department, setDepartment] = useState('');
  const [otherDepartment, setOtherDepartment] = useState('');
  const [classYear, setClassYear] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [codeOk, setCodeOk] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<LocalSignup | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useBodyScrollLock(forgotOpen || demoOpen);
  useEffect(() => {
    setMounted(true);
    if (new URLSearchParams(window.location.search).get('panel') === 'register') {
      setPanel('register');
    }
  }, []);

  useEffect(() => {
    if (!demoOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDemoOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [demoOpen]);

  function openPanel(next: Panel) {
    setPanel(next);
    setError(null);
    setNotice(null);
    setCodeOk(false);
    setCode('');
    setConfirm('');
    setFirstName('');
    setLastName('');
    setPhone({ country: DEFAULT_PHONE_COUNTRY, national: '' });
    setFieldErrors({});
    setDepartment('');
    setOtherDepartment('');
    setClassYear('');
    setStudentNo('');
  }

  function openForgot() {
    setForgotOpen(true);
    setError(null);
    setCodeOk(false);
    setCode('');
    setConfirm('');
    setPassword('');
  }

  function closeForgot() {
    setForgotOpen(false);
    setStepsOpen(false);
    setError(null);
    setCodeOk(false);
    setCode('');
    setConfirm('');
    setPassword('');
  }

  useEffect(() => {
    if (!forgotOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (stepsOpen) {
        setStepsOpen(false);
        return;
      }
      closeForgot();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [forgotOpen, stepsOpen]);

  useEffect(() => {
    if (panel !== 'pending' || !pending) return;
    const check = () => {
      const current = findSignupByEmail(pending.email);
      if (current?.status === 'approved') {
        setPending(current);
        setNotice('Yönetici onayladı. Yeni şifrenle giriş yapabilirsin.');
        setPanel('login');
      }
    };
    check();
    const timer = window.setInterval(check, 1000);
    window.addEventListener('storage', check);
    window.addEventListener('ems-signups', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', check);
      window.removeEventListener('ems-signups', check);
    };
  }, [panel, pending]);

  async function enterDemo(role: AppRole) {
    const response = await fetch('/api/demo/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    const payload = (await response.json().catch(() => null)) as { role?: string; error?: string } | null;
    if (!response.ok || !isAppRole(payload?.role)) {
      setError(response.status === 404 ? 'Demo girişi kapalı' : payload?.error ?? 'Demo girişi başarısız');
      return false;
    }
    router.replace(homePathForRole(payload.role));
    router.refresh();
    return true;
  }

  async function enterAs(role: AppRole) {
    return enterDemo(role);
  }

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const key = email.trim().toLowerCase();
      const override = passwordOverride(key);
      if (override) {
        if (password !== override) {
          setError('Şifre hatalı');
          return;
        }
        const builtin = DEMO_ACCOUNTS.find((account) => account.email === key);
        await enterAs(builtin?.role ?? 'student');
        return;
      }

      const signup = findSignupByEmail(key);
      if (signup?.status === 'pending') {
        setPending(signup);
        setPanel('pending');
        setError('Kaydın henüz onaylanmadı. Öğrenci kimliğinle yöneticiye git.');
        return;
      }

      if (findSignup(key, password)) {
        await enterAs('student');
        return;
      }

      const supabase = createClient();
      const { error: signError } = await supabase.auth.signInWithPassword({ email, password });
      if (signError) {
        setError(userErrorMessage(signError));
        return;
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError('Oturum açılamadı');
        return;
      }
      const { data: profile } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', user.id)
        .maybeSingle();
      if (!profile?.is_active || !isAppRole(profile.role)) {
        setError('Profil bulunamadı veya pasif');
        await supabase.auth.signOut();
        return;
      }
      router.replace(homePathForRole(profile.role));
      router.refresh();
    } catch (err) {
      setError(userErrorMessage(err, 'Giriş başarısız'));
    } finally {
      setLoading(false);
    }
  }

  function setFieldError(key: FieldKey, message: string | null) {
    setFieldErrors((current) => {
      const next = { ...current };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  }

  function onRegister(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const phoneCheck = checkPhone(phone.country, phone.national);
    const problems: Partial<Record<FieldKey, string>> = {};
    const first = nameProblem(firstName, 'first', lang);
    if (first) problems.firstName = first;
    const last = nameProblem(lastName, 'last', lang);
    if (last) problems.lastName = last;
    const student = studentNoProblem(studentNo, lang);
    if (student) problems.studentNo = student;
    if (!phoneCheck.ok) problems.phone = phoneProblemText(phoneCheck.reason, phone.country, lang);
    const mail = emailProblem(email, lang);
    if (mail) problems.email = mail;
    const pw = newPasswordProblem(password, lang);
    if (pw) problems.password = pw;
    if (password !== confirm) problems.confirm = lang === 'tr' ? 'Şifreler aynı değil.' : "Passwords don't match.";
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0 || !phoneCheck.ok) {
      setError(lang === 'tr' ? 'Kırmızı işaretli alanları düzelt.' : 'Fix the fields marked in red.');
      return;
    }
    const normalizedPhone = phoneCheck.e164;
    if (department === OTHER_DEPARTMENT && !otherDepartment.trim()) {
      setError('Bölüm adını yaz');
      return;
    }
    if (!department) {
      setError('Bölüm seç');
      return;
    }
    if (!classYear) {
      setError('Sınıf seç');
      return;
    }
    const key = email.trim().toLowerCase();
    if (DEMO_ACCOUNTS.some((account) => account.email === key)) {
      setError('Bu e-posta demo hesaplarda kayıtlı');
      return;
    }
    const record = saveSignup({
      email: key,
      password,
      firstName: tidyName(firstName, lang),
      lastName: tidyName(lastName, lang),
      fullName: `${tidyName(firstName, lang)} ${tidyName(lastName, lang)}`,
      studentNo: normalizeStudentNo(studentNo),
      phone: normalizedPhone,
      department: department === OTHER_DEPARTMENT ? otherDepartment.trim() : department,
      classYear,
    });
    setPassword('');
    setConfirm('');
    setPending(record);
    setNotice(null);
    setPanel('pending');
  }

  function onCheckCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError('E-posta gerekli');
      return;
    }
    if (!isResetCode(code)) {
      setError('Kod geçersiz. Yönetici kodunu veya QR içeriğini gir.');
      return;
    }
    setCodeOk(true);
  }

  function onResetPassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Şifre en az 8 karakter olmalı');
      return;
    }
    if (password !== confirm) {
      setError('Şifreler aynı değil');
      return;
    }
    savePasswordOverride(email, password);
    setPassword('');
    setConfirm('');
    setNotice('Şifre yenilendi. Yeni şifrenle giriş yap.');
    setForgotOpen(false);
    setCodeOk(false);
    setCode('');
    setPanel('login');
  }

  const title =
    panel === 'register' ? 'Kayıt ol' : panel === 'pending' ? 'Onay bekleniyor' : 'Giriş yap';

  const resetSteps = [
    {
      title: 'Ekip sayfasına gir',
      body: (
        <>
          <a href="/ekip" className="font-medium text-ink underline">Ekip</a> sayfasından şifre sıfırlama iste.
        </>
      ),
    },
    {
      title: 'Ekiple iletişime geç',
      body: 'Öğrenci kimlik kartını yanında bulundur. Kim olduğunu ekip doğrular.',
    },
    {
      title: 'Kod veya QR al',
      body: 'Ekip sana bir kod verir ya da aynı kodu QR olarak okutur.',
    },
    {
      title: 'Yeni şifreni oluştur',
      body: 'Kodu forma yaz. Doğrulama bitince yeni şifreni belirle.',
    },
  ];

  const forgotModal =
    mounted && forgotOpen
      ? createPortal(
          <>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="forgot-title"
              className="fixed inset-0 z-[100] overflow-y-auto bg-slate-900/70 backdrop-blur-md"
            >
              <div className="flex min-h-full items-center justify-center px-4 py-6">
                <div
                  className={`${cardClass} relative w-full max-w-md p-6 sm:p-8`}
                  data-scroll-lock-allow=""
                  onClick={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    aria-label="Bilgi"
                    aria-haspopup="dialog"
                    aria-expanded={stepsOpen}
                    onClick={() => setStepsOpen(true)}
                    className="absolute left-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-ink hover:bg-slate-50"
                  >
                    <FiInfo className="h-6 w-6" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="Kapat"
                    onClick={closeForgot}
                    className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-ink hover:bg-slate-50"
                  >
                    <FiX className="h-5 w-5" aria-hidden />
                  </button>
                  <div className="mb-5 flex flex-col items-center text-center">
                    <BrandMark size="lg" className="mb-3 ring-2 ring-[#221C46]/10" />
                    <h2 id="forgot-title" className="font-display text-xl font-extrabold tracking-tight text-ink">{APP_NAME}</h2>
                    <p className="mt-1 text-xs text-slate-500">{APP_TAGLINE}</p>
                    <p className="mt-3 text-sm font-semibold text-slate-800">Şifremi unuttum</p>
                  </div>
                  {!codeOk ? (
                    <form onSubmit={onCheckCode} className="space-y-4">
                      <div>
                        <label htmlFor="resetEmail" className={labelClass}>E-posta</label>
                        <input id="resetEmail" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
                      </div>
                      <div>
                        <label htmlFor="resetCode" className={labelClass}>Yönetici kodu</label>
                        <ResetCodeField id="resetCode" value={code} onChange={setCode} />
                      </div>
                      {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
                      <button type="submit" className={primaryButtonClass}>Kodu doğrula</button>
                    </form>
                  ) : (
                    <form onSubmit={onResetPassword} className="space-y-4">
                      <div>
                        <label htmlFor="newPassword" className={labelClass}>Yeni şifre</label>
                        <PasswordField id="newPassword" autoComplete="new-password" strength locale={lang} value={password} onChange={setPassword} />
                      </div>
                      <div>
                        <label htmlFor="newConfirm" className={labelClass}>Yeni şifre tekrar</label>
                        <PasswordField id="newConfirm" autoComplete="new-password" locale={lang} value={confirm} onChange={setConfirm} />
                      </div>
                      {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
                      <button type="submit" className={primaryButtonClass}>Şifreyi kaydet ve girişe dön</button>
                    </form>
                  )}
                </div>
              </div>
            </div>
            {stepsOpen ? (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="reset-steps-title"
                className="fixed inset-0 z-[110] overflow-y-auto bg-slate-900/70 backdrop-blur-md"
                onClick={() => setStepsOpen(false)}
              >
                <div className="flex min-h-full items-center justify-center px-4 py-6">
                  <section
                    className={`${cardClass} w-full max-w-md p-6 sm:p-8`}
                    data-scroll-lock-allow=""
                    onClick={(event) => event.stopPropagation()}
                  >
                    <p id="reset-steps-title" className="text-center text-sm font-semibold text-slate-800">Nasıl sıfırlanır</p>
                    <ol className="mt-6 flex flex-col gap-5">
                      {resetSteps.map((step, index) => (
                        <li key={step.title} className="flex gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#221C46] text-xs font-semibold text-white">
                            {index + 1}
                          </span>
                          <span>
                            <p className="text-sm font-semibold text-ink">{step.title}</p>
                            <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{step.body}</p>
                          </span>
                        </li>
                      ))}
                    </ol>
                    <p className="mt-6 text-center text-sm">
                      <button type="button" className={linkButtonClass} onClick={() => setStepsOpen(false)}>Kapat</button>
                    </p>
                  </section>
                </div>
              </div>
            ) : null}
          </>,
          document.body,
        )
      : null;

  return (
    <div className={`flex min-h-[100dvh] flex-col items-center bz-canvas px-4 lg:px-10 ${panel === 'login' ? 'justify-center gap-8 py-6 lg:h-[100dvh] lg:overflow-hidden' : 'overflow-y-auto py-6'}`}>
      <div className={`${cardClass} flex w-full max-w-md flex-col p-6 sm:p-8 ${panel === 'login' ? '' : 'my-auto lg:max-w-3xl'}`}>
          <div className="mb-5 flex flex-col items-center text-center lg:mb-4">
            <Link href="/" className="mb-3" aria-label="Ana sayfa">
              <BrandMark size="lg" className="!h-14 !w-14" />
            </Link>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">{APP_NAME}</h1>
            <p className="mt-1 text-xs font-medium text-ink-muted">{APP_TAGLINE}</p>
            <p className="mt-4 rounded-full bg-grape-50 px-3.5 py-1 text-sm font-semibold text-grape-700">{title}</p>
          </div>

          {notice ? (
            <p className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
              {notice}
            </p>
          ) : null}

          {panel === 'login' ? (
            <form onSubmit={onLogin} className="space-y-4">
                <div>
                  <label htmlFor="email" className={labelClass}>E-posta</label>
                  <input id="email" type="email" inputMode="email" autoComplete="username email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setEmail((v) => v.trim())} />
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label htmlFor="password" className="text-sm font-medium text-gray-700">Şifre</label>
                    <button type="button" className={linkButtonClass} aria-haspopup="dialog" aria-expanded={forgotOpen} onClick={openForgot}>
                      Şifremi unuttum
                    </button>
                  </div>
                  <PasswordField id="password" autoComplete="current-password" locale={lang} value={password} onChange={setPassword} />
                </div>
                {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
                <button type="submit" className={primaryButtonClass} disabled={loading}>
                  {loading ? 'Giriş yapılıyor…' : 'Giriş yap'}
                </button>
                <p className="text-center text-sm text-slate-600">
                  Hesabın yok mu?{' '}
                  <button type="button" className={linkButtonClass} onClick={() => openPanel('register')}>
                    Kayıt ol
                  </button>
                </p>
              </form>
          ) : null}

          {panel === 'register' ? (
            <form onSubmit={onRegister} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="firstName" className={labelClass}>Ad</label>
                <input id="firstName" autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" required maxLength={40} aria-invalid={Boolean(fieldErrors.firstName)} aria-describedby="firstName-err" className={`${inputClass}${fieldErrors.firstName ? ' !border-red-300' : ''}`} value={firstName} onChange={(e) => { setFirstName(e.target.value); setFieldError('firstName', null); }} onBlur={() => { if (firstName.trim()) { setFirstName(tidyName(firstName, lang)); setFieldError('firstName', nameProblem(firstName, 'first', lang)); } }} />
                <FieldError id="firstName-err" message={fieldErrors.firstName} />
              </div>
              <div>
                <label htmlFor="lastName" className={labelClass}>Soyad</label>
                <input id="lastName" autoComplete="family-name" autoCapitalize="words" enterKeyHint="next" required maxLength={40} aria-invalid={Boolean(fieldErrors.lastName)} aria-describedby="lastName-err" className={`${inputClass}${fieldErrors.lastName ? ' !border-red-300' : ''}`} value={lastName} onChange={(e) => { setLastName(e.target.value); setFieldError('lastName', null); }} onBlur={() => { if (lastName.trim()) { setLastName(tidyName(lastName, lang)); setFieldError('lastName', nameProblem(lastName, 'last', lang)); } }} />
                <FieldError id="lastName-err" message={fieldErrors.lastName} />
              </div>
              <div>
                <label htmlFor="studentNo" className={labelClass}>Öğrenci no</label>
                <input id="studentNo" inputMode="text" autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off" enterKeyHint="next" required maxLength={STUDENT_NO_MAX} placeholder="202100184" aria-invalid={Boolean(fieldErrors.studentNo)} aria-describedby="studentNo-err" className={`${inputClass}${fieldErrors.studentNo ? ' !border-red-300' : ''}`} value={studentNo} onChange={(e) => { setStudentNo(normalizeStudentNo(e.target.value)); setFieldError('studentNo', null); }} onBlur={() => { if (studentNo) setFieldError('studentNo', studentNoProblem(studentNo, lang)); }} />
                <FieldError id="studentNo-err" message={fieldErrors.studentNo} />
              </div>
              <div>
                <label htmlFor="phone" className={labelClass}>Telefon</label>
                <PhoneField id="phone" required locale={lang} value={phone} onChange={(next) => { setPhone(next); setFieldError('phone', null); }} error={fieldErrors.phone} />
              </div>
              <div>
                <label htmlFor="department" className={labelClass}>Bölüm</label>
                <FormSelect
                  id="department"
                  placeholder="Seç"
                  value={department}
                  options={DEPARTMENT_CHOICES}
                  onChange={(next) => {
                    setDepartment(next);
                    const allowed = new Set(classOptions(next).map((item) => item.value));
                    setClassYear((current) => (allowed.has(current) ? current : ''));
                  }}
                />
              </div>
              {department === OTHER_DEPARTMENT ? (
                <div>
                  <label htmlFor="departmentOther" className={labelClass}>Bölümün</label>
                  <input
                    id="departmentOther"
                    required
                    className={inputClass}
                    placeholder="Örneğin Coğrafya"
                    value={otherDepartment}
                    onChange={(e) => setOtherDepartment(e.target.value)}
                  />
                </div>
              ) : null}
              <div>
                <label htmlFor="classYear" className={labelClass}>Sınıf</label>
                <FormSelect
                  id="classYear"
                  placeholder="Seç"
                  value={classYear}
                  options={classOptions(department)}
                  onChange={setClassYear}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="regEmail" className={labelClass}>E-posta</label>
                <input id="regEmail" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" required maxLength={254} aria-invalid={Boolean(fieldErrors.email)} aria-describedby="regEmail-err" className={`${inputClass}${fieldErrors.email ? ' !border-red-300' : ''}`} value={email} onChange={(e) => { setEmail(e.target.value); setFieldError('email', null); }} onBlur={() => { const v = email.trim(); setEmail(v); if (v) setFieldError('email', emailProblem(v, lang)); }} />
                <FieldError id="regEmail-err" message={fieldErrors.email} />
              </div>
              <div>
                <label htmlFor="regPassword" className={labelClass}>Şifre</label>
                <PasswordField id="regPassword" autoComplete="new-password" strength locale={lang} value={password} onChange={(v) => { setPassword(v); setFieldError('password', null); }} error={fieldErrors.password} />
              </div>
              <div>
                <label htmlFor="regConfirm" className={labelClass}>Şifre tekrar</label>
                <PasswordField id="regConfirm" autoComplete="new-password" locale={lang} value={confirm} onChange={(v) => { setConfirm(v); setFieldError('confirm', null); }} error={fieldErrors.confirm ?? (confirm && password && confirm.length >= password.length && confirm !== password ? (lang === 'tr' ? 'Şifreler aynı değil.' : "Passwords don't match.") : null)} />
              </div>
              </div>
              {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
              <button type="submit" className={primaryButtonClass}>Kaydı tamamla</button>
              <p className="text-center text-sm text-slate-600">
                Zaten hesabın var mı?{' '}
                <button type="button" className={linkButtonClass} onClick={() => openPanel('login')}>Giriş yap</button>
              </p>
            </form>
          ) : null}

          {panel === 'pending' && pending ? (
            <div className="space-y-4 text-center">
              <p className="text-sm leading-relaxed text-slate-600">
                Kaydın alındı. Öğrenci kimlik kartınla yöneticiye git. Yönetici bu QR kodu okur veya kodu onaylar. Onay gelmeden giriş yapamazsın.
              </p>
              <img
                src={`/api/qr?code=${encodeURIComponent(pending.approvalCode)}`}
                alt=""
                className="mx-auto h-44 w-44 rounded-2xl bg-white p-2 ring-1 ring-slate-200"
              />
              <p className="text-sm font-semibold tracking-wide text-ink">{pending.approvalCode}</p>
              <p className="text-xs text-slate-500">QR yalnızca bu onay kodunu taşır. Adın ve öğrenci numaran kodun içinde yoktur.</p>
              <p className="text-sm text-slate-600">Onay bekleniyor…</p>
              <button type="button" className={linkButtonClass} onClick={() => openPanel('login')}>
                Giriş ekranına dön
              </button>
            </div>
          ) : null}
      </div>
      {DEMO_UI_ENABLED && panel === 'login' ? (
        <div className="w-full max-w-md text-center">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={demoOpen}
            className="text-[11px] font-medium uppercase tracking-wide text-slate-400 hover:text-slate-600"
            onClick={() => setDemoOpen(true)}
          >
            Geçici demo
          </button>
        </div>
      ) : null}
      {DEMO_UI_ENABLED && mounted && demoOpen
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Geçici demo"
              className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/70 px-4 backdrop-blur-md"
              onClick={() => setDemoOpen(false)}
            >
              <div
                className={`${cardClass} w-full max-w-sm p-4`}
                data-scroll-lock-allow=""
                onClick={(event) => event.stopPropagation()}
              >
                <p className="px-1 pb-3 text-center text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  Geçici demo
                </p>
                <div className="flex flex-col gap-2">
                  {DEMO_ACCOUNTS.map((account) => (
                    <button
                      key={account.email}
                      type="button"
                      className={`${btnSecondary} w-full justify-center px-3 py-2 text-sm`}
                      disabled={loading}
                      onClick={() => {
                        setDemoOpen(false);
                        setError(null);
                        setLoading(true);
                        void enterDemo(account.role).finally(() => setLoading(false));
                      }}
                    >
                      {account.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      {forgotModal}
    </div>
  );
}
