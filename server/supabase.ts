import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_PROJECT_ID = 'omefrdthxrywojqpuiom';
export const DEFAULT_SUPABASE_URL = `https://${SUPABASE_PROJECT_ID}.supabase.co`;

let client: SupabaseClient | null = null;

export function getSupabaseUrl(): string {
  return process.env.SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL;
}

function getValidServiceKey(): string | null {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!serviceKey || /^MY_/i.test(serviceKey) || /^your[-_]/i.test(serviceKey) || serviceKey.length < 20) {
    return null;
  }
  return serviceKey;
}

export function isSupabaseConfigured(): boolean {
  return getValidServiceKey() !== null;
}

export function getSupabaseStatus() {
  return {
    projectId: SUPABASE_PROJECT_ID,
    url: getSupabaseUrl(),
    configured: isSupabaseConfigured(),
    mode: isSupabaseConfigured() ? ('supabase' as const) : ('local_store_awaiting_key' as const),
  };
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const serviceKey = getValidServiceKey();
  if (!serviceKey) return null;
  if (!client) {
    client = createClient(getSupabaseUrl(), serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return client;
}
