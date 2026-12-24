-- VASTRA Luxury Fashion E-Commerce Schema for Supabase (PostgreSQL)
-- Run this migration in your Supabase SQL Editor to provision all tables, indexes, and RLS policies.

create extension if not exists "pgcrypto";

-- 1. Profiles (linked to Supabase auth.users or standalone app users)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null default '',
  phone text not null default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  password_hash text,
  email_verified boolean not null default false,
  notification_orders boolean not null default true,
  notification_promos boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Categories & Collections
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  gender text not null check (gender in ('women', 'men', 'unisex')),
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  season text not null default 'Autumn / Winter 2026',
  description text not null default '',
  hero_image text not null default '',
  created_at timestamptz not null default now()
);

-- 3. Products & Variants
create table if not exists public.products (
  id text primary key,
  slug text not null unique,
  sku text not null unique,
  name text not null,
  gender text not null check (gender in ('women', 'men', 'unisex')),
  category text not null,
  collection text not null,
  price_cents integer not null check (price_cents > 0),
  compare_at_cents integer check (compare_at_cents is null or compare_at_cents >= price_cents),
  currency text not null default 'USD',
  description text not null,
  fabric text not null,
  care text not null,
  origin text not null default 'Made in Italy',
  fit_note text not null default 'Relaxed tailored fit',
  images jsonb not null default '[]'::jsonb,
  object_position text not null default '50% 20%',
  tags jsonb not null default '[]'::jsonb,
  is_new boolean not null default false,
  is_trending boolean not null default false,
  is_featured boolean not null default false,
  is_sale boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id text primary key,
  product_id text not null references public.products(id) on delete cascade,
  color_name text not null,
  color_hex text not null,
  size text not null,
  stock integer not null default 0 check (stock >= 0),
  low_stock_threshold integer not null default 4,
  unique (product_id, color_name, size)
);

-- 4. Addresses
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'Home',
  recipient_name text not null,
  phone text not null,
  line1 text not null,
  line2 text not null default '',
  city text not null,
  state text not null,
  postal_code text not null,
  country text not null default 'United States',
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- 5. Carts & Wishlists
create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  coupon_code text,
  updated_at timestamptz not null default now()
);

create table if not exists public.wishlists (
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id text not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- 6. Coupons
create table if not exists public.coupons (
  code text primary key,
  description text not null,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value integer not null check (discount_value > 0),
  min_order_cents integer not null default 0,
  max_discount_cents integer,
  active boolean not null default true,
  usage_count integer not null default 0,
  usage_limit integer,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- 7. Orders, Items & Payments
create table if not exists public.orders (
  id text primary key,
  order_number text not null unique,
  idempotency_key text unique,
  user_id uuid references public.profiles(id) on delete set null,
  customer_email text not null,
  shipping_address jsonb not null,
  subtotal_cents integer not null,
  discount_cents integer not null default 0,
  shipping_cents integer not null default 0,
  tax_cents integer not null default 0,
  total_cents integer not null,
  coupon_code text,
  payment_method text not null check (payment_method in ('card_sandbox', 'upi_sandbox', 'cod')),
  payment_status text not null check (payment_status in ('pending', 'authorized_sandbox', 'paid_sandbox', 'cod_due', 'failed', 'refunded')),
  order_status text not null check (order_status in ('confirmed', 'preparing', 'shipped', 'delivered', 'cancellation_requested', 'cancelled', 'return_requested', 'returned')),
  tracking_number text,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  product_id text not null references public.products(id),
  variant_id text not null,
  product_name text not null,
  color_name text not null,
  size text not null,
  image text not null,
  unit_price_cents integer not null,
  quantity integer not null check (quantity > 0)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  provider text not null default 'sandbox',
  provider_ref text not null,
  amount_cents integer not null,
  currency text not null default 'USD',
  status text not null,
  created_at timestamptz not null default now()
);

-- 8. Reviews, Returns, Support, Alerts & Logs
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  author_name text not null,
  rating integer not null check (rating between 1 and 5),
  title text not null,
  body text not null,
  status text not null default 'approved' check (status in ('pending', 'approved', 'rejected')),
  verified_purchase boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.returns (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  request_type text not null check (request_type in ('cancellation', 'return')),
  reason text not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'refunded', 'declined')),
  created_at timestamptz not null default now()
);

create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  created_at timestamptz not null default now()
);

create table if not exists public.back_in_stock (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id) on delete cascade,
  variant_id text not null,
  email text not null,
  created_at timestamptz not null default now(),
  unique (variant_id, email)
);

create table if not exists public.newsletter_subscribers (
  email text primary key,
  consent_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Indexes for fast filtering, pagination, and lookup
create index if not exists idx_products_gender_category on public.products (gender, category) where active = true;
create index if not exists idx_products_collection on public.products (collection) where active = true;
create index if not exists idx_variants_product on public.product_variants (product_id);
create index if not exists idx_orders_user on public.orders (user_id, created_at desc);
create index if not exists idx_orders_number on public.orders (order_number);
create index if not exists idx_reviews_product on public.reviews (product_id, status);
create index if not exists idx_audit_logs_created on public.audit_logs (created_at desc);

-- Row Level Security (Enable on all tables; service_role bypasses for server-side API)
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.addresses enable row level security;
alter table public.carts enable row level security;
alter table public.wishlists enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reviews enable row level security;
alter table public.coupons enable row level security;
alter table public.audit_logs enable row level security;

-- Public read access for active catalog items and approved reviews
create policy "Public read active products" on public.products for select using (active = true);
create policy "Public read variants" on public.product_variants for select using (true);
create policy "Public read approved reviews" on public.reviews for select using (status = 'approved');

-- Owner-scoped policies for user data
create policy "Users view own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id);
create policy "Users manage own addresses" on public.addresses for all using (auth.uid() = user_id);
create policy "Users manage own cart" on public.carts for all using (auth.uid() = user_id);
create policy "Users manage own wishlist" on public.wishlists for all using (auth.uid() = user_id);
create policy "Users view own orders" on public.orders for select using (auth.uid() = user_id);
