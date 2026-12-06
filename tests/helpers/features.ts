import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function source(relativeToRepo: string) {
  try {
    return readFileSync(fileURLToPath(new URL(`../../${relativeToRepo}`, import.meta.url)), 'utf8');
  } catch {
    return '';
  }
}

/**
 * True once PAY-01 (payment API authorization) is on this branch: every
 * payment route calls requireRole(). Tests written for PAY-01 behaviour run
 * only then, so TEST-01 and PAY-01 can merge in either order without a red
 * main. Set FORCE_PAY01_TESTS=1 to run them anyway. PAY-01 or PAY-02 should delete this flag and its skipIf() calls.
 */
export const PAY01_MERGED =
  process.env.FORCE_PAY01_TESTS === '1' ||
  ['claims', 'cash', 'custody', 'participants'].every((name) =>
  source(`src/app/api/payments/${name}/route.ts`).includes('requireRole(')
);
