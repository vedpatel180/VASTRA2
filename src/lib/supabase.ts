import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_PROJECT_ID = 'omefrdthxrywojqpuiom';
const rawSupabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  `https://${SUPABASE_PROJECT_ID}.supabase.co`;
const supabaseUrl = (() => {
  try {
    return new URL(rawSupabaseUrl).origin;
  } catch {
    return rawSupabaseUrl.replace(/\/(rest|functions)\/v\d+$/i, '').replace(/\/+$/, '');
  }
})();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

let browserClient: SupabaseClient | null = null;

export function isSupabaseClientConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

/**
 * Returns the browser-safe Supabase client when VITE_SUPABASE_ANON_KEY is provided.
 * Never store or embed service_role keys in client code.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseAnonKey) return null;
  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabaseAnonKey);
  }
  return browserClient;
}
