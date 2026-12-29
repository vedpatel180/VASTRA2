import type {
  SwapListing,
  SwapOwnerSummary,
  SwapReview,
  SwapTransaction,
  SwapTransactionStage,
} from '../types.ts';

export const SWAP_CATEGORIES = [
  'Luxury Clothing',
  'Streetwear',
  'Sneakers',
  'Accessories',
  'Outerwear',
  'Tailoring',
  'Dresses',
] as const;

export const SWAP_CONDITIONS = ['New', 'Like New', 'Used'] as const;

export const SWAP_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'OS'] as const;

export const SWAP_REQUEST_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  countered: 'Countered',
  accepted: 'Accepted',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
  in_progress: 'In Progress',
  completed: 'Completed',
  disputed: 'Disputed',
};

export const SWAP_STAGE_STEPS: Array<{ key: SwapTransactionStage; label: string }> = [
  { key: 'request_accepted', label: 'Request Accepted' },
  { key: 'shipping_submitted', label: 'Shipping Submitted' },
  { key: 'items_dispatched', label: 'Items Dispatched' },
  { key: 'delivery_confirmed', label: 'Delivery Confirmed' },
  { key: 'completed', label: 'Swap Completed' },
];

export interface SwapFilterOptions {
  category?: string;
  brand?: string;
  size?: string;
  condition?: string;
  availability?: 'all' | 'available' | 'reserved' | 'swapped';
  minValueCents?: number | null;
  maxValueCents?: number | null;
  query?: string;
  sort?: 'recent' | 'value_desc' | 'value_asc';
}

export function filterSwapListings(
  listings: SwapListing[],
  filters: SwapFilterOptions = {},
): SwapListing[] {
  const q = (filters.query || '').trim().toLowerCase();
  const cat = (filters.category || 'all').toLowerCase();
  const brand = (filters.brand || '').trim().toLowerCase();
  const size = (filters.size || 'all').toLowerCase();
  const cond = (filters.condition || 'all').toLowerCase();
  const avail = filters.availability || 'all';

  const result = listings.filter((item) => {
    if (item.status === 'pending_approval' || item.status === 'rejected' || item.status === 'removed') {
      return false;
    }
    if (avail !== 'all' && item.status !== avail) return false;
    if (cat !== 'all' && item.category.toLowerCase() !== cat) return false;
    if (brand && !item.brand.toLowerCase().includes(brand)) return false;
    if (size !== 'all' && item.size.toLowerCase() !== size) return false;
    if (cond !== 'all' && item.condition.toLowerCase() !== cond) return false;

    const val = item.estimatedValueCents ?? item.originalPriceCents ?? 0;
    if (filters.minValueCents != null && val < filters.minValueCents) return false;
    if (filters.maxValueCents != null && val > filters.maxValueCents) return false;

    if (q) {
      const hay = `${item.title} ${item.brand} ${item.category} ${item.description} ${item.ownerName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...result];
  sorted.sort((a, b) => {
    if (filters.sort === 'value_desc') {
      return (b.estimatedValueCents ?? 0) - (a.estimatedValueCents ?? 0);
    }
    if (filters.sort === 'value_asc') {
      return (a.estimatedValueCents ?? 0) - (b.estimatedValueCents ?? 0);
    }
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
  return sorted;
}

export function validateSwapRequestInput(params: {
  requesterId: string | null | undefined;
  isSuspended?: boolean;
  targetListing: SwapListing | undefined;
  offeredListing: SwapListing | undefined;
  hasDuplicateActive: boolean;
}): { ok: boolean; error?: string } {
  if (!params.requesterId) {
    return { ok: false, error: 'Please sign in to send a swap request.' };
  }
  if (params.isSuspended) {
    return { ok: false, error: 'Your account is suspended and cannot initiate swaps.' };
  }
  if (!params.targetListing) {
    return { ok: false, error: 'Requested item was not found.' };
  }
  if (!params.offeredListing) {
    return { ok: false, error: 'Select one of your available listings to offer.' };
  }
  if (params.targetListing.ownerId === params.requesterId) {
    return { ok: false, error: 'You cannot request a swap for your own item.' };
  }
  if (params.offeredListing.ownerId !== params.requesterId) {
    return { ok: false, error: 'You can only offer an item that you own.' };
  }
  if (params.targetListing.status !== 'available') {
    return { ok: false, error: 'The requested item is no longer available for swap.' };
  }
  if (params.offeredListing.status !== 'available') {
    return { ok: false, error: 'Your offered item must be available and not reserved.' };
  }
  if (params.targetListing.id === params.offeredListing.id) {
    return { ok: false, error: 'Offered item and requested item cannot be the same.' };
  }
  if (params.hasDuplicateActive) {
    return { ok: false, error: 'An active swap request already exists between these two items.' };
  }
  return { ok: true };
}

export function computeSwapTransactionStage(
  tx: Pick<
    SwapTransaction,
    | 'stage'
    | 'shippingA'
    | 'shippingB'
    | 'dispatchedA'
    | 'dispatchedB'
    | 'deliveredA'
    | 'deliveredB'
    | 'confirmedReceiptA'
    | 'confirmedReceiptB'
  >,
): SwapTransactionStage {
  if (tx.stage === 'disputed') return 'disputed';
  if (tx.confirmedReceiptA && tx.confirmedReceiptB) return 'completed';
  if (tx.deliveredA && tx.deliveredB) return 'delivery_confirmed';
  if (tx.dispatchedA && tx.dispatchedB) return 'items_dispatched';
  if (tx.shippingA && tx.shippingB) return 'shipping_submitted';
  return 'request_accepted';
}

export function computeSwapOwnerSummary(
  userId: string,
  username: string,
  reviews: SwapReview[],
  transactions: SwapTransaction[],
): SwapOwnerSummary {
  const userReviews = reviews.filter((r) => r.revieweeId === userId);
  const completedSwaps = transactions.filter(
    (t) => t.stage === 'completed' && (t.userAId === userId || t.userBId === userId),
  ).length;
  const disputedSwaps = transactions.filter(
    (t) => t.stage === 'disputed' && (t.userAId === userId || t.userBId === userId),
  ).length;
  const totalFinished = completedSwaps + disputedSwaps;
  const avg =
    userReviews.length > 0
      ? Number((userReviews.reduce((s, r) => s + r.rating, 0) / userReviews.length).toFixed(1))
      : 0;
  const reliability =
    totalFinished > 0 ? Math.round((completedSwaps / totalFinished) * 100) : 100;
  const parts = (username || '').trim().split(/\s+/).filter(Boolean);
  const avatarInitials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : (parts[0] || 'VS').slice(0, 2).toUpperCase();

  return {
    userId,
    username: username || 'Collector',
    avatarInitials,
    averageRating: avg,
    reviewCount: userReviews.length,
    completedSwaps,
    reliabilityPercent: reliability,
    verified: completedSwaps > 0,
  };
}
