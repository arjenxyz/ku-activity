/**
 * Ürün adı tek yerden yönetilir. Değiştirmek için yalnızca bu değerleri güncelle.
 * Bu bağımsız, kişisel bir projedir; herhangi bir üniversite veya kurumla resmî bağı yoktur.
 */
export const APP_NAME = 'Buluşuruz';
export const APP_SHORT_NAME = 'Buluşuruz';
export const APP_TAGLINE = 'Topluluk etkinliklerinin tatlı hali';
export const APP_TAGLINE_TR =
  'Gezi, tanışma, atölye… Hangisi seni çekiyorsa, kaydını iki dokunuşta tamamla.';
/** Yasal sayfalarda ve footer'da gösterilen bağımsızlık notu */
export const APP_DISCLAIMER =
  'Buluşuruz bağımsız, kişisel bir projedir. Herhangi bir üniversite, fakülte veya resmî kurumla bağlantısı yoktur.';
/** İngilizce e-postalar için aynı not */
export const APP_DISCLAIMER_EN =
  'Buluşuruz is an independent, personal project. It is not affiliated with any university, faculty or official institution.';
export const DEFAULT_APP_URL = '';
export const DEFAULT_SUPPORT_EMAIL = '';
export const DEFAULT_DEVELOPER_NAME = '';

/** Ana site / genel marka ikonu (public/brand/ altındaki SVG'den üretilir) */
export const APP_ICON = '/brand/app-icon.png';

/** @deprecated use APP_ICON */
export const CREWLEDGER_APP_ICON = APP_ICON;

/** Student app icon (reuses existing design asset) */
export const STUDENT_APP_ICON = APP_ICON;

/** @deprecated use STUDENT_APP_ICON */
export const PERSONNEL_APP_ICON = STUDENT_APP_ICON;

/** Admin / staff app icon */
export const ADMIN_APP_ICON = APP_ICON;

export type AppIconVariant = 'student' | 'staff' | 'admin' | 'personnel';

const APP_ICON_BY_VARIANT: Record<AppIconVariant, string> = {
  student: STUDENT_APP_ICON,
  staff: ADMIN_APP_ICON,
  admin: ADMIN_APP_ICON,
  personnel: STUDENT_APP_ICON,
};

export function appIconForVariant(variant: AppIconVariant) {
  return APP_ICON_BY_VARIANT[variant];
}

export function appIconFileName(variant: AppIconVariant) {
  return APP_ICON_BY_VARIANT[variant].replace(/^\//, '');
}

export function notificationMonochromeIconPath(
  variant: AppIconVariant,
  size: 96 | 192 = 96
) {
  const folder = variant === 'student' || variant === 'personnel' ? 'personnel' : 'admin';
  return `/icons/${folder}/notification/${size}`;
}
