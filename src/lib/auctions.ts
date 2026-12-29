import type {
  AuctionBidRecord,
  AuctionFilterOptions,
  AuctionListing,
  AuctionStatus,
  PublicAuctionListing,
} from '../types.ts';

export const AUCTION_CATEGORIES = [
  'Outerwear',
  'Shirts',
  'Dresses',
  'Tailoring',
  'Trousers',
  'Knitwear',
  'Accessories',
  'Footwear',
] as const;

export const AUCTION_CONDITIONS = ['New', 'Like New', 'Used'] as const;

export const AUCTION_DURATIONS_HOURS = [
  { label: '24 hours', hours: 24 },
  { label: '3 days', hours: 72 },
  { label: '5 days', hours: 120 },
  { label: '7 days', hours: 168 },
] as const;

export const ENDING_SOON_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 hours
export const AUCTION_PAYMENT_DEADLINE_HOURS = 48;

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  ended: boolean;
  isEndingSoon: boolean;
  label: string;
}

export function maskBidderName(fullName: string, bidderId?: string): string {
  const cleaned = (fullName || '').trim();
  if (!cleaned) {
    const suffix = bidderId ? bidderId.replace(/[^a-zA-Z0-9]/g, '').slice(-3).toUpperCase() : '01';
    return `Collector ${suffix || '01'}`;
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const first = parts[0];
  const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1][0].toUpperCase()}.` : '';
  if (first.length <= 2) {
    return `${first[0]}*${lastInitial}`;
  }
  return `${first[0]}${'*'.repeat(Math.min(4, first.length - 2))}${first[first.length - 1]}${lastInitial}`;
}

export function getEffectiveAuctionStatus(
  auction: Pick<AuctionListing, 'status' | 'startTime' | 'endTime' | 'bidCount' | 'reservePriceCents' | 'currentBidCents'>,
  nowMs: number = Date.now(),
): AuctionStatus {
  if (
    auction.status === 'pending_approval' ||
    auction.status === 'rejected' ||
    auction.status === 'removed' ||
    auction.status === 'sold' ||
    auction.status === 'unsold'
  ) {
    return auction.status;
  }
  const startMs = Date.parse(auction.startTime);
  const endMs = Date.parse(auction.endTime);
  if (Number.isFinite(endMs) && nowMs >= endMs) {
    if (auction.bidCount > 0) {
      const reserveMet =
        auction.reservePriceCents == null || auction.currentBidCents >= auction.reservePriceCents;
      return reserveMet ? 'sold' : 'unsold';
    }
    return 'ended';
  }
  if (Number.isFinite(startMs) && nowMs < startMs) {
    return 'scheduled';
  }
  return 'live';
}

export function isAuctionReserveMet(
  auction: Pick<AuctionListing, 'bidCount' | 'currentBidCents' | 'reservePriceCents'>,
): boolean {
  if (auction.reservePriceCents == null || auction.reservePriceCents <= 0) return true;
  return auction.bidCount > 0 && auction.currentBidCents >= auction.reservePriceCents;
}

export function getMinimumNextBidCents(
  auction: Pick<AuctionListing, 'startingBidCents' | 'currentBidCents' | 'minIncrementCents' | 'bidCount'>,
): number {
  if (auction.bidCount === 0 || auction.currentBidCents <= 0) {
    return auction.startingBidCents;
  }
  return auction.currentBidCents + Math.max(100, auction.minIncrementCents);
}

export interface BidValidationResult {
  ok: boolean;
  error?: string;
  minimumBidCents: number;
}

export function validateBidAmount(
  auction: Pick<
    AuctionListing,
    'status' | 'startTime' | 'endTime' | 'sellerId' | 'startingBidCents' | 'currentBidCents' | 'minIncrementCents' | 'bidCount' | 'highestBidderId'
  >,
  bidderId: string | null | undefined,
  amountCents: number,
  nowMs: number = Date.now(),
  options: { isSuspended?: boolean } = {},
): BidValidationResult {
  const minimumBidCents = getMinimumNextBidCents(auction);

  if (!bidderId) {
    return { ok: false, error: 'Please sign in to place a bid.', minimumBidCents };
  }
  if (options.isSuspended) {
    return { ok: false, error: 'Your account is currently suspended from bidding.', minimumBidCents };
  }
  if (auction.sellerId === bidderId) {
    return { ok: false, error: 'You cannot bid on your own auction listing.', minimumBidCents };
  }

  const effectiveStatus = getEffectiveAuctionStatus(auction, nowMs);
  if (effectiveStatus === 'scheduled') {
    return { ok: false, error: 'This auction has not started yet.', minimumBidCents };
  }
  if (effectiveStatus !== 'live') {
    return { ok: false, error: 'This auction has already ended.', minimumBidCents };
  }

  if (!Number.isFinite(amountCents) || !Number.isInteger(amountCents) || amountCents <= 0) {
    return { ok: false, error: 'Enter a valid bid amount.', minimumBidCents };
  }
  if (amountCents < minimumBidCents) {
    const formatted = `$${(minimumBidCents / 100).toFixed(2)}`;
    return {
      ok: false,
      error: `Your bid must be at least ${formatted}.`,
      minimumBidCents,
    };
  }
  if (auction.highestBidderId === bidderId && amountCents === auction.currentBidCents) {
    return { ok: false, error: 'You already hold the highest bid at this amount.', minimumBidCents };
  }

  return { ok: true, minimumBidCents };
}

export function formatAuctionCountdown(endTimeIso: string, nowMs: number = Date.now()): CountdownParts {
  const endMs = Date.parse(endTimeIso);
  if (!Number.isFinite(endMs)) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalMs: 0,
      ended: true,
      isEndingSoon: false,
      label: 'Auction Ended',
    };
  }
  const diffMs = endMs - nowMs;
  if (diffMs <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalMs: 0,
      ended: true,
      isEndingSoon: false,
      label: 'Auction Ended',
    };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const label = days > 0 ? `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s` : `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;

  return {
    days,
    hours,
    minutes,
    seconds,
    totalMs: diffMs,
    ended: false,
    isEndingSoon: diffMs <= ENDING_SOON_WINDOW_MS,
    label,
  };
}

export function getAuctionStatusLabel(status: AuctionStatus): string {
  switch (status) {
    case 'pending_approval':
      return 'Pending approval';
    case 'scheduled':
      return 'Upcoming';
    case 'live':
      return 'Live';
    case 'ended':
      return 'Ended';
    case 'sold':
      return 'Sold';
    case 'unsold':
      return 'Reserve not met';
    case 'rejected':
      return 'Rejected';
    case 'removed':
      return 'Removed';
  }
}

export function getUserBidStatus(
  auction: Pick<AuctionListing, 'status' | 'startTime' | 'endTime' | 'bidCount' | 'reservePriceCents' | 'currentBidCents' | 'highestBidderId' | 'winnerId'>,
  userId: string | null | undefined,
  hasBid: boolean,
  nowMs: number = Date.now(),
): 'winning' | 'outbid' | 'won' | 'lost' | null {
  if (!userId || !hasBid) return null;
  const effective = getEffectiveAuctionStatus(auction, nowMs);
  if (effective === 'sold') {
    return (auction.winnerId || auction.highestBidderId) === userId ? 'won' : 'lost';
  }
  if (effective === 'ended' || effective === 'unsold') {
    return 'lost';
  }
  return auction.highestBidderId === userId ? 'winning' : 'outbid';
}

export function filterAndSortAuctions<T extends Pick<
  PublicAuctionListing | AuctionListing,
  'title' | 'brand' | 'category' | 'description' | 'status' | 'startTime' | 'endTime' | 'startingBidCents' | 'currentBidCents' | 'bidCount' | 'createdAt'
>>(
  auctions: T[],
  filters: AuctionFilterOptions = {},
  nowMs: number = Date.now(),
): T[] {
  const {
    category = 'all',
    status = 'all',
    minPriceCents = null,
    maxPriceCents = null,
    sort = 'ending_soon',
    query = '',
  } = filters;
  const q = query.trim().toLowerCase();

  const filtered = auctions.filter((auction) => {
    const effective = getEffectiveAuctionStatus(
      {
        status: auction.status,
        startTime: auction.startTime,
        endTime: auction.endTime,
        bidCount: auction.bidCount,
        currentBidCents: auction.currentBidCents,
        reservePriceCents:
          'reservePriceCents' in auction && typeof auction.reservePriceCents === 'number'
            ? auction.reservePriceCents
            : null,
      },
      nowMs,
    );

    if (effective === 'pending_approval' || effective === 'rejected' || effective === 'removed') {
      return false;
    }

    if (status === 'live' && effective !== 'live') return false;
    if (status === 'scheduled' && effective !== 'scheduled') return false;
    if (status === 'ended' && !['ended', 'sold', 'unsold'].includes(effective)) return false;

    if (category && category !== 'all' && auction.category.toLowerCase() !== category.toLowerCase()) {
      return false;
    }

    const displayPrice = auction.bidCount > 0 ? auction.currentBidCents : auction.startingBidCents;
    if (minPriceCents != null && displayPrice < minPriceCents) return false;
    if (maxPriceCents != null && displayPrice > maxPriceCents) return false;

    if (q) {
      const hay = `${auction.title} ${auction.brand} ${auction.category} ${auction.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const priceA = a.bidCount > 0 ? a.currentBidCents : a.startingBidCents;
    const priceB = b.bidCount > 0 ? b.currentBidCents : b.startingBidCents;
    switch (sort) {
      case 'highest_bid':
        return priceB - priceA;
      case 'lowest_bid':
        return priceA - priceB;
      case 'most_bids':
        return b.bidCount - a.bidCount;
      case 'newest':
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      case 'ending_soon':
      default: {
        const aEnd = Date.parse(a.endTime);
        const bEnd = Date.parse(b.endTime);
        const aEnded = aEnd <= nowMs;
        const bEnded = bEnd <= nowMs;
        if (aEnded !== bEnded) return aEnded ? 1 : -1;
        return aEnded ? bEnd - aEnd : aEnd - bEnd;
      }
    }
  });
  return sorted;
}

export function sortBidsDescending(bids: AuctionBidRecord[]): AuctionBidRecord[] {
  return [...bids].sort((a, b) => {
    if (b.amountCents !== a.amountCents) return b.amountCents - a.amountCents;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}
