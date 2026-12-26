import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';

export function getEdgeSupabaseAdmin(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')?.trim();
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  if (!url || !serviceKey) {
    throw new Error('Supabase runtime secrets are missing inside Edge Function.');
  }
  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function deriveOwnerKey(
  req: Request,
  userId?: string | null,
  guestSessionId?: string | null,
): Promise<string> {
  const cleanUser = typeof userId === 'string' ? userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) : '';
  if (cleanUser.length >= 4) {
    return `user:${cleanUser}`;
  }
  const cleanGuest =
    typeof guestSessionId === 'string' ? guestSessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
  const forwarded = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  const ipHash = (await sha256Hex(forwarded)).slice(0, 12);
  if (cleanGuest.length >= 8) {
    return `guest:${cleanGuest}:${ipHash}`;
  }
  return `ip:${ipHash}`;
}

export async function consumeFeatureQuota(
  supabase: SupabaseClient,
  ownerKey: string,
  feature: string,
  dailyLimit: number,
): Promise<{ allowed: boolean; remaining: number; used: number }> {
  const { data, error } = await supabase.rpc('consume_ai_quota', {
    p_owner_key: ownerKey,
    p_feature: feature,
    p_daily_limit: dailyLimit,
  });
  if (error || !Array.isArray(data) || data.length === 0) {
    throw new Error('Quota table unavailable. Run migration 0002_vastra_ai_features.sql first.');
  }
  const row = data[0] as { allowed: boolean; remaining: number; used: number };
  return row;
}

export async function readCachedPayload<T>(supabase: SupabaseClient, cacheKey: string): Promise<T | null> {
  const { data, error } = await supabase
    .from('ai_response_cache')
    .select('payload, expires_at')
    .eq('cache_key', cacheKey)
    .maybeSingle();

  if (error || !data) return null;
  if (new Date(data.expires_at).getTime() <= Date.now()) {
    return null;
  }
  return data.payload as T;
}

export async function writeCachedPayload(
  supabase: SupabaseClient,
  cacheKey: string,
  feature: string,
  payload: unknown,
  ttlSeconds: number,
): Promise<void> {
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  await supabase.from('ai_response_cache').upsert(
    {
      cache_key: cacheKey,
      feature,
      payload,
      expires_at: expiresAt,
    },
    { onConflict: 'cache_key' },
  );
}
