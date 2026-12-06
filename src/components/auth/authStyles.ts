export const inputClass =
  'w-full px-4 py-3 border border-grape-100 dark:border-slate-600 bg-white dark:bg-slate-900 placeholder-ink-muted/60 text-ink dark:text-white rounded-2xl focus:outline-none focus:ring-4 focus:ring-grape-200/60 focus:border-grape-400 transition';

export const labelClass = 'block text-sm font-semibold text-ink-soft dark:text-gray-300 mb-1.5';

export const primaryButtonClass =
  'bz-btn w-full min-h-touch focus:outline-none focus:ring-4 focus:ring-grape-200 disabled:opacity-70 disabled:cursor-not-allowed';

export const linkButtonClass =
  'text-grape-600 dark:text-grape-300 hover:text-grape-800 dark:hover:text-grape-200 font-semibold transition-colors text-sm';

export const methodToggleWrapClass =
  'flex bg-grape-50 dark:bg-slate-800 p-1 rounded-full border border-grape-100 dark:border-slate-700';

export function methodToggleBtnClass(active: boolean) {
  return `flex-1 py-2 px-4 rounded-full text-sm font-semibold transition-all ${
    active
      ? 'bg-white dark:bg-slate-700 text-grape-700 dark:text-grape-300 shadow-soft'
      : 'text-ink-muted dark:text-gray-400 hover:text-ink dark:hover:text-gray-200'
  }`;
}
