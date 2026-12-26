-- VASTRA AI Features Foundation (Additive Migration — No Existing Data Altered)
-- Run in Supabase SQL Editor for project: omefrdthxrywojqpuiom

-- 1. Per-user & per-guest-session daily usage quota tracking
create table if not exists public.ai_usage_quotas (
  owner_key text not null,
  feature text not null check (
    feature in (
      'shopping_assistant',
      'visual_search',
      'wardrobe_tag',
      'complete_look',
      'review_summary',
      'product_copy'
    )
  ),
  window_date date not null default current_date,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (owner_key, feature, window_date)
);

-- 2. Short-lived & summary response cache to reduce latency and Gemini API usage
create table if not exists public.ai_response_cache (
  cache_key text primary key,
  feature text not null,
  payload jsonb not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_cache_feature_expires
  on public.ai_response_cache (feature, expires_at desc);

-- 3. Enable Row Level Security on all AI foundation tables
alter table public.ai_usage_quotas enable row level security;
alter table public.ai_response_cache enable row level security;

-- Signed-in Supabase users can inspect their own quota counters; Edge Functions (service_role) manage increments
drop policy if exists "Users read own ai quotas" on public.ai_usage_quotas;
create policy "Users read own ai quotas"
  on public.ai_usage_quotas
  for select
  using (auth.uid() is not null and owner_key = ('user:' || auth.uid()::text));

-- Public read access only for non-sensitive cached product review summaries
drop policy if exists "Public read review summary cache" on public.ai_response_cache;
create policy "Public read review summary cache"
  on public.ai_response_cache
  for select
  using (feature = 'review_summary' and expires_at > now());

-- 4. Atomic daily quota check-and-increment helper callable only by service_role inside Edge Functions
create or replace function public.consume_ai_quota(
  p_owner_key text,
  p_feature text,
  p_daily_limit integer
) returns table (allowed boolean, remaining integer, used integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used integer;
begin
  if p_daily_limit <= 0 then
    return query select false, 0, 0;
    return;
  end if;

  insert into public.ai_usage_quotas (owner_key, feature, window_date, request_count, updated_at)
  values (p_owner_key, p_feature, current_date, 0, now())
  on conflict (owner_key, feature, window_date) do nothing;

  select request_count into v_used
  from public.ai_usage_quotas
  where owner_key = p_owner_key
    and feature = p_feature
    and window_date = current_date
  for update;

  if v_used >= p_daily_limit then
    return query select false, 0, v_used;
    return;
  end if;

  update public.ai_usage_quotas
  set request_count = v_used + 1,
      updated_at = now()
  where owner_key = p_owner_key
    and feature = p_feature
    and window_date = current_date;

  return query select true, greatest(0, p_daily_limit - (v_used + 1)), v_used + 1;
end;
$$;

revoke all on function public.consume_ai_quota(text, text, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(text, text, integer) to service_role;
