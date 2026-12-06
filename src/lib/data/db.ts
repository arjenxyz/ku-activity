import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { createClient } from '@/utils/supabase/server';

/** Supabase client typed with the generated schema. */
export type Db = SupabaseClient<Database>;

/**
 * Request-scoped client for the signed-in user (RLS applies).
 * Use this in every Wave C route handler; the service role is not used unless a spec allows it.
 */
export async function getDb(): Promise<Db> {
  return (await createClient()) as unknown as Db;
}

export { isUuid } from '@/lib/api-validation';
