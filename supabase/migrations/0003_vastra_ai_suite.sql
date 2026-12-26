-- VASTRA AI Suite Extension (Strictly Additive Migration — Preserves Existing Data & Tables)
-- Run in Supabase SQL Editor for project: omefrdthxrywojqpuiom
-- Prerequisite: supabase/migrations/0002_vastra_ai_features.sql

-- 1. Explicit Photo Processing Consent Log (supports signed-in users and guest sessions)
create table if not exists public.ai_photo_consents (
  id uuid primary key default gen_random_uuid(),
  owner_key text not null,
  feature text not null check (feature in ('visual_search', 'wardrobe_tag')),
  consent_version text not null default 'v1',
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists idx_ai_photo_consents_owner
  on public.ai_photo_consents (owner_key, feature, granted_at desc);

-- 2. Wardrobe Auto-Tagging Items (owner-scoped; supports user corrections & deletion)
create table if not exists public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  owner_key text not null,
  auth_user_id uuid references auth.users(id) on delete cascade,
  storage_path text,
  image_mime_type text not null default 'image/jpeg',
  detected_type text not null,
  detected_color_name text not null,
  detected_color_hex text not null default '#2C2B29',
  clothing_type text not null,
  color_name text not null,
  color_hex text not null default '#2C2B29',
  pattern text not null default 'Solid',
  season text not null default 'All-season',
  material_hint text not null default '',
  style_notes text not null default '',
  user_corrected boolean not null default false,
  consent_granted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_wardrobe_items_owner
  on public.wardrobe_items (owner_key, created_at desc);

-- 3. Enable Row Level Security (strict owner isolation; Edge Functions use service_role)
alter table public.ai_photo_consents enable row level security;
alter table public.wardrobe_items enable row level security;

drop policy if exists "Users read own photo consents" on public.ai_photo_consents;
create policy "Users read own photo consents"
  on public.ai_photo_consents
  for select
  using (auth.uid() is not null and owner_key = ('user:' || auth.uid()::text));

drop policy if exists "Users read own wardrobe items" on public.wardrobe_items;
create policy "Users read own wardrobe items"
  on public.wardrobe_items
  for select
  using (auth.uid() is not null and auth_user_id = auth.uid());

drop policy if exists "Users update own wardrobe items" on public.wardrobe_items;
create policy "Users update own wardrobe items"
  on public.wardrobe_items
  for update
  using (auth.uid() is not null and auth_user_id = auth.uid())
  with check (auth.uid() is not null and auth_user_id = auth.uid());

drop policy if exists "Users delete own wardrobe items" on public.wardrobe_items;
create policy "Users delete own wardrobe items"
  on public.wardrobe_items
  for delete
  using (auth.uid() is not null and auth_user_id = auth.uid());

-- 4. Private Storage Bucket for Wardrobe Photos (4 MB limit, image MIME types only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wardrobe-photos',
  'wardrobe-photos',
  false,
  4194304,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 4194304,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Owner-scoped storage policies (folder name = auth.uid())
drop policy if exists "Users upload own wardrobe photos" on storage.objects;
create policy "Users upload own wardrobe photos"
  on storage.objects
  for insert
  with check (
    bucket_id = 'wardrobe-photos'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users read own wardrobe photos" on storage.objects;
create policy "Users read own wardrobe photos"
  on storage.objects
  for select
  using (
    bucket_id = 'wardrobe-photos'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own wardrobe photos" on storage.objects;
create policy "Users delete own wardrobe photos"
  on storage.objects
  for delete
  using (
    bucket_id = 'wardrobe-photos'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );
