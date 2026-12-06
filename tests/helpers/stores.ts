/**
 * Every in-memory store key on globalThis (see the `store()` functions in
 * src/lib/**). Deleting them makes the next call re-seed demo data.
 * Add new keys here when a store is added; the prefix sweep below also
 * catches renamed `__ems*` keys.
 */
export const MEMORY_STORE_KEYS = [
  '__emsEventCatalogV4',
  '__emsRegStoreV2',
  '__emsPaymentStoreV4',
  '__emsProfileStore',
  '__emsSponsorsV3',
  '__emsTeamMembersV1',
  '__emsTeamStoreV1',
  '__emsEventDeleteChallenges',
  '__emsEmailTestSends',
] as const;

/** Keys that hold expensive non-data singletons and must survive resets. */
const KEEP = new Set(['__emsTessWorker', '__emsTessWorkerPromise']);

export function resetMemoryStores() {
  const g = globalThis as Record<string, unknown>;
  for (const key of MEMORY_STORE_KEYS) delete g[key];
  for (const key of Object.keys(g)) {
    if (key.startsWith('__ems') && !KEEP.has(key)) delete g[key];
  }
}
