-- VASTRA Live Auction System Schema (Supabase / PostgreSQL)
-- Extends existing profiles and orders tables without modifying existing commerce flows.

alter table public.profiles
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspension_reason text;

alter table public.orders
  add column if not exists order_type text not null default 'standard' check (order_type in ('standard', 'auction')),
  add column if not exists auction_id text;

-- 1. Auction listings (one-to-one with auction product record for seamless marketplace curation)
create table if not exists public.auctions (
  id text primary key,
  slug text not null unique,
  seller_id text not null,
  seller_name text not null,
  title text not null,
  brand text not null,
  category text not null,
  size text not null,
  condition text not null check (condition in ('New', 'Like New', 'Used')),
  description text not null,
  fabric text,
  color text,
  origin text,
  images jsonb not null default '[]'::jsonb,
  object_position text not null default '50% 18%',
  retail_price_cents integer not null check (retail_price_cents >= 0),
  starting_bid_cents integer not null check (starting_bid_cents > 0),
  current_bid_cents integer not null check (current_bid_cents >= starting_bid_cents),
  min_increment_cents integer not null check (min_increment_cents > 0),
  reserve_price_cents integer check (reserve_price_cents is null or reserve_price_cents >= starting_bid_cents),
  start_time timestamptz not null,
  end_time timestamptz not null check (end_time > start_time),
  duration_hours integer not null check (duration_hours > 0),
  status text not null check (status in ('pending_approval', 'scheduled', 'live', 'ended', 'sold', 'unsold', 'rejected', 'removed')),
  rejection_reason text,
  bid_count integer not null default 0 check (bid_count >= 0),
  bidder_count integer not null default 0 check (bidder_count >= 0),
  highest_bidder_id text,
  highest_bidder_label text,
  winner_id text,
  winner_label text,
  winning_bid_cents integer,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending', 'paid', 'failed', 'expired')),
  payment_deadline timestamptz,
  payment_ref text,
  order_id text references public.orders(id) on delete set null,
  order_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Bids (immutable audit ledger of placed bids)
create table if not exists public.auction_bids (
  id text primary key,
  auction_id text not null references public.auctions(id) on delete cascade,
  bidder_id text not null,
  bidder_label text not null,
  amount_cents integer not null check (amount_cents > 0),
  created_at timestamptz not null default now()
);

-- 3. Auction winners (explicit winner & settlement tracking)
create table if not exists public.auction_winners (
  auction_id text primary key references public.auctions(id) on delete cascade,
  winner_id text not null,
  winner_label text not null,
  winning_bid_cents integer not null check (winning_bid_cents > 0),
  payment_deadline timestamptz not null,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending', 'paid', 'failed', 'expired')),
  order_id text references public.orders(id) on delete set null,
  declared_at timestamptz not null default now()
);

-- 4. Auction payments (masked gateway references only — never store sensitive card numbers/CVVs)
create table if not exists public.auction_payments (
  id uuid primary key default gen_random_uuid(),
  auction_id text not null references public.auctions(id) on delete cascade,
  order_id text references public.orders(id) on delete set null,
  buyer_id text not null,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'USD',
  method text not null check (method in ('card_sandbox', 'upi_sandbox')),
  status text not null check (status in ('pending', 'paid', 'failed', 'expired')),
  provider_ref text not null,
  created_at timestamptz not null default now()
);

-- 5. Auction notifications
create table if not exists public.auction_notifications (
  id text primary key,
  user_id text not null,
  type text not null,
  title text not null,
  message text not null,
  auction_id text references public.auctions(id) on delete set null,
  auction_title text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 6. Reported / suspicious auctions
create table if not exists public.auction_reports (
  id text primary key,
  auction_id text not null references public.auctions(id) on delete cascade,
  auction_title text not null,
  reporter_id text not null,
  reporter_email text not null,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed', 'resolved')),
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_auctions_status_end on public.auctions (status, end_time asc);
create index if not exists idx_auctions_category on public.auctions (category);
create index if not exists idx_auctions_seller on public.auctions (seller_id);
create index if not exists idx_auction_bids_auction_amount on public.auction_bids (auction_id, amount_cents desc);
create index if not exists idx_auction_bids_bidder on public.auction_bids (bidder_id, created_at desc);
create index if not exists idx_auction_notifications_user on public.auction_notifications (user_id, read, created_at desc);
create index if not exists idx_auction_reports_status on public.auction_reports (status, created_at desc);

-- Row Level Security (server-side API uses service_role)
alter table public.auctions enable row level security;
alter table public.auction_bids enable row level security;
alter table public.auction_winners enable row level security;
alter table public.auction_payments enable row level security;
alter table public.auction_notifications enable row level security;
alter table public.auction_reports enable row level security;

create policy "Public read approved auctions" on public.auctions
  for select using (status in ('scheduled', 'live', 'ended', 'sold', 'unsold'));
