import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_OPTIONS,
  LOCALE_STORAGE_KEY,
  LOCALES,
  parseLocale,
  readStoredLocale,
} from '@/lib/i18n/locale';

function createStorage(values: Record<string, string> = {}) {
  const entries = new Map(Object.entries(values));
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
    entries,
  };
}

describe('locale configuration', () => {
  it('only exposes Turkish and English and defaults to Turkish', () => {
    expect(DEFAULT_LOCALE).toBe('tr');
    expect(parseLocale(null)).toBe('tr');
    expect(LOCALES).toEqual(['tr', 'en']);
    expect(LOCALE_OPTIONS.map(({ id }) => id)).toEqual(['en', 'tr']);
    expect(LOCALE_COOKIE).toBe('bz_locale');
    expect(LOCALE_STORAGE_KEY).toBe('bz_locale');
  });

  it('migrates the previous stored locale and removes its key', () => {
    const previousKey = ['crew', 'ledger'].join('') + '_locale';
    const storage = createStorage({ [previousKey]: 'en' });

    expect(readStoredLocale(storage)).toBe('en');
    expect(storage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(storage.getItem(previousKey)).toBeNull();
  });
});
