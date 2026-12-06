/**
 * Cookie jar seen by the `next/headers` mock in `tests/helpers/setup.ts`.
 * Use it to drive the real getSiteSession() (e.g. forged demo cookies).
 */
const jar = new Map<string, string>();

export function setRequestCookies(cookies: Record<string, string>) {
  jar.clear();
  for (const [name, value] of Object.entries(cookies)) jar.set(name, value);
}

export function clearRequestCookies() {
  jar.clear();
}

export function cookieJar() {
  return {
    get(name: string) {
      const value = jar.get(name);
      return value === undefined ? undefined : { name, value };
    },
    getAll() {
      return [...jar.entries()].map(([name, value]) => ({ name, value }));
    },
    has(name: string) {
      return jar.has(name);
    },
    set(name: string, value: string) {
      jar.set(name, value);
    },
    delete(name: string) {
      jar.delete(name);
    },
  };
}
