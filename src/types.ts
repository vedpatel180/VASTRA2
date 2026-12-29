export type Gender = 'women' | 'men' | 'unisex';
export type UserRole = 'customer' | 'admin';

export interface ProductVariant {
  id: string;
  colorName: string;
  colorHex: string;
  size: string;
  stock: number;
  lowStockThreshold: number;
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  name: string;
  gender: Gender;
  category: string;
  collection: string;
  priceCents: number;
  compareAtCents?: number | null;
  description: string;
  fabric: string;
  care: string;
  origin: string;
  fitNote: string;
  images: string[];
  objectPosition?: string;
  tags: string[];
  isNew?: boolean;
  isTrending?: boolean;
  isFeatured?: boolean;
  isSale?: boolean;
  active: boolean;
  variants: ProductVariant[];
  createdAt: string;
}

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface HydratedCartItem extends CartItem {
  productName: string;
  slug: string;
  colorName: string;
  colorHex: string;
  size: string;
  image: string;
  objectPosition?: string;
  unitPriceCents: number;
  lineTotalCents: number;
  availableStock: number;
}

export interface Coupon {
  code: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderCents: number;
  maxDiscountCents?: number;
  active: boolean;
  usageCount: number;
  usageLimit?: number;
  expiresAt?: string;
}

export interface Address {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault?: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: UserRole;
  emailVerified: boolean;
  notificationOrders: boolean;
  notificationPromos: boolean;
  addresses: Address[];
  wishlist: string[];
  suspended?: boolean;
  suspensionReason?: string;
  createdAt: string;
}

export type PaymentMethod = 'card_sandbox' | 'upi_sandbox' | 'cod';
export type PaymentStatus = 'pending' | 'authorized_sandbox' | 'paid_sandbox' | 'cod_due' | 'failed' | 'refunded';
export type OrderStatus =
  | 'confirmed'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'cancellation_requested'
  | 'cancelled'
  | 'return_requested'
  | 'returned';

export interface OrderItem {
  productId: string;
  variantId: string;
  productName: string;
  colorName: string;
  size: string;
  image: string;
  objectPosition?: string;
  unitPriceCents: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  idempotencyKey?: string;
  userId?: string | null;
  customerEmail: string;
  shippingAddress: Omit<Address, 'id' | 'isDefault'>;
  items: OrderItem[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  couponCode?: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef: string;
  orderStatus: OrderStatus;
  trackingNumber?: string;
  notes?: string;
  orderType?: 'standard' | 'auction';
  auctionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailDeliveryInfo {
  sent: boolean;
  mode: 'smtp' | 'preview_only';
  to: string;
  subject: string;
  note: string;
  errorCode?: string;
}

export interface Review {
  id: string;
  productId: string;
  authorName: string;
  userId?: string | null;
  rating: number;
  title: string;
  body: string;
  status: 'pending' | 'approved' | 'rejected';
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  customerEmail: string;
  requestType: 'cancellation' | 'return';
  reason: string;
  status: 'requested' | 'approved' | 'refunded' | 'declined';
  createdAt: string;
}

export interface SupportRequest {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface PricingSummary {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  freeShippingThresholdCents: number;
  remainingForFreeShippingCents: number;
  appliedCoupon: Coupon | null;
  couponError: string | null;
}

export type PageRoute =
  | 'home'
  | 'shop'
  | 'women'
  | 'men'
  | 'collections'
  | 'new-arrivals'
  | 'trending'
  | 'sale'
  | 'auctions'
  | 'auction-detail'
  | 'fashion-battle'
  | 'battle-arena'
  | 'fashion-swap'
  | 'swap-detail'
  | 'product'
  | 'wishlist'
  | 'wardrobe'
  | 'checkout'
  | 'order-confirmation'
  | 'track-order'
  | 'account'
  | 'admin'
  | 'about'
  | 'contact'
  | 'faqs'
  | 'size-guide'
  | 'shipping-policy'
  | 'returns-policy'
  | 'privacy-policy'
  | 'terms'
  | 'not-found';

export type AuctionStatus =
  | 'pending_approval'
  | 'scheduled'
  | 'live'
  | 'ended'
  | 'sold'
  | 'unsold'
  | 'rejected'
  | 'removed';

export type AuctionCondition = 'New' | 'Like New' | 'Used';

export type AuctionPaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'expired';

export type AuctionNotificationType =
  | 'bid_placed'
  | 'outbid'
  | 'auction_won'
  | 'auction_lost'
  | 'ending_soon'
  | 'payment_success'
  | 'payment_failed'
  | 'listing_approved'
  | 'listing_rejected'
  | 'new_bid_received';

export interface AuctionBidRecord {
  id: string;
  auctionId: string;
  bidderId: string;
  bidderLabel: string;
  amountCents: number;
  createdAt: string;
  isCurrentUser?: boolean;
}

export interface AuctionListing {
  id: string;
  slug: string;
  sellerId: string;
  sellerName: string;
  title: string;
  brand: string;
  category: string;
  size: string;
  condition: AuctionCondition;
  description: string;
  fabric?: string;
  color?: string;
  origin?: string;
  images: string[];
  objectPosition?: string;
  retailPriceCents: number;
  startingBidCents: number;
  currentBidCents: number;
  minIncrementCents: number;
  reservePriceCents?: number | null;
  hasReserve: boolean;
  reserveMet: boolean;
  startTime: string;
  endTime: string;
  durationHours: number;
  status: AuctionStatus;
  rejectionReason?: string;
  bidCount: number;
  bidderCount: number;
  highestBidderId?: string | null;
  highestBidderLabel?: string | null;
  winnerId?: string | null;
  winnerLabel?: string | null;
  winningBidCents?: number | null;
  paymentStatus: AuctionPaymentStatus;
  paymentDeadline?: string | null;
  paymentRef?: string | null;
  orderId?: string | null;
  orderNumber?: string | null;
  endingSoonNotifiedFor?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicAuctionListing extends Omit<AuctionListing, 'reservePriceCents' | 'highestBidderId' | 'winnerId' | 'endingSoonNotifiedFor'> {
  isSeller?: boolean;
  isHighestBidder?: boolean;
  isWinner?: boolean;
  userHighestBidCents?: number | null;
  userBidStatus?: 'winning' | 'outbid' | 'won' | 'lost' | null;
}

export interface AuctionReport {
  id: string;
  auctionId: string;
  auctionTitle: string;
  reporterId: string;
  reporterEmail: string;
  reason: string;
  status: 'open' | 'reviewed' | 'dismissed' | 'resolved';
  createdAt: string;
}

export interface AuctionNotification {
  id: string;
  userId: string;
  type: AuctionNotificationType;
  title: string;
  message: string;
  auctionId?: string;
  auctionTitle?: string;
  read: boolean;
  createdAt: string;
}

export interface AuctionFilterOptions {
  category?: string;
  status?: 'all' | 'live' | 'scheduled' | 'ended';
  minPriceCents?: number | null;
  maxPriceCents?: number | null;
  sort?: 'ending_soon' | 'highest_bid' | 'lowest_bid' | 'newest' | 'most_bids';
  query?: string;
}

export interface AuctionDashboardData {
  myBids: Array<{
    auction: PublicAuctionListing;
    myHighestBidCents: number;
    status: 'winning' | 'outbid' | 'won' | 'lost';
  }>;
  myAuctions: PublicAuctionListing[];
  wonAuctions: Array<{
    auction: PublicAuctionListing;
    order: Order | null;
  }>;
}

// ==================================================================
// Fashion Battle Types
// ==================================================================

export type BattleStatus =
  | 'upcoming'
  | 'live'
  | 'ending_soon'
  | 'ended'
  | 'completed';

export type BattleEntryStatus = 'pending_approval' | 'approved' | 'rejected' | 'removed';

export type BattleCategory =
  | 'Quiet Luxury'
  | 'Streetwear'
  | 'Eveningwear'
  | 'Outerwear'
  | 'Tailoring'
  | 'Minimalist'
  | 'Accessories';

export interface BattleEntry {
  id: string;
  battleId?: string | null;
  creatorId: string;
  creatorName: string;
  creatorAvatar?: string;
  title: string;
  description: string;
  category: string;
  brand?: string;
  theme: string;
  tags: string[];
  images: string[];
  objectPosition?: string;
  status: BattleEntryStatus;
  rejectionReason?: string;
  votesReceived: number;
  createdAt: string;
  updatedAt: string;
}

export interface FashionBattle {
  id: string;
  title: string;
  theme: string;
  category: string;
  description: string;
  featured: boolean;
  trending: boolean;
  startTime: string;
  endTime: string;
  status: BattleStatus;
  entryA: BattleEntry;
  entryB: BattleEntry;
  votesA: number;
  votesB: number;
  totalVotes: number;
  winnerSide?: 'A' | 'B' | 'tie' | null;
  winnerEntryId?: string | null;
  winnerUserId?: string | null;
  winnerUsername?: string | null;
  rewardsIssued?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicFashionBattle extends FashionBattle {
  userVotedSide?: 'A' | 'B' | null;
  canVote?: boolean;
  userIsParticipant?: boolean;
}

export interface BattleVoteRecord {
  id: string;
  battleId: string;
  voterId: string;
  side: 'A' | 'B';
  entryId: string;
  createdAt: string;
}

export interface BattleResultRecord {
  id: string;
  battleId: string;
  battleTitle: string;
  theme: string;
  winnerSide: 'A' | 'B' | 'tie';
  winnerEntryId: string | null;
  winnerUserId: string | null;
  winnerUsername: string;
  votesA: number;
  votesB: number;
  totalVotes: number;
  finalizedAt: string;
}

export type RewardBadge = 'Fashion Champion' | 'Weekly Winner' | 'Battle Finalist' | 'Style Contender';

export interface UserReward {
  id: string;
  userId: string;
  username: string;
  battleId: string;
  battleTitle: string;
  badge: RewardBadge;
  points: number;
  couponCode?: string;
  couponDiscountLabel?: string;
  issuedAt: string;
}

export interface BattleLeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarInitials: string;
  totalWins: number;
  totalVotesReceived: number;
  rewardPoints: number;
  badges: RewardBadge[];
}

export interface BattleDashboardData {
  mySubmissions: BattleEntry[];
  myActiveBattles: PublicFashionBattle[];
  myVotes: Array<{
    battle: PublicFashionBattle;
    side: 'A' | 'B';
    votedAt: string;
  }>;
  myBattleHistory: PublicFashionBattle[];
  myWins: BattleResultRecord[];
  myRewards: UserReward[];
}

// ==================================================================
// Fashion Swap Zone Types
// ==================================================================

export type SwapCondition = 'New' | 'Like New' | 'Used';

export type SwapListingStatus =
  | 'pending_approval'
  | 'available'
  | 'reserved'
  | 'swapped'
  | 'rejected'
  | 'removed';

export type SwapCashPreference = 'even_swap' | 'open_to_cash' | 'cash_required';

export interface SwapListing {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerRating?: number;
  ownerCompletedSwaps?: number;
  title: string;
  description: string;
  images: string[];
  objectPosition?: string;
  brand: string;
  category: string;
  size: string;
  condition: SwapCondition;
  originalPriceCents?: number | null;
  estimatedValueCents?: number | null;
  preferredCategories: string[];
  preferredSizes: string[];
  cashPreference: SwapCashPreference;
  featured: boolean;
  trending: boolean;
  status: SwapListingStatus;
  rejectionReason?: string;
  activeSwapRequestId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SwapRequestStatus =
  | 'pending'
  | 'countered'
  | 'accepted'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'in_progress'
  | 'completed'
  | 'disputed';

export interface SwapOfferSnapshot {
  offeredListingId: string;
  offeredTitle: string;
  offeredImage: string;
  offeredBrand: string;
  offeredSize: string;
  cashDiffCents: number; // positive = requester pays owner; negative = owner pays requester
  note?: string;
  proposedById: string;
  proposedAt: string;
}

export interface SwapRequest {
  id: string;
  targetListingId: string;
  targetListingTitle: string;
  targetListingImage: string;
  targetListingBrand: string;
  targetListingSize: string;
  targetOwnerId: string;
  targetOwnerName: string;
  requesterId: string;
  requesterName: string;
  offeredListingId: string;
  offeredListingTitle: string;
  offeredListingImage: string;
  offeredListingBrand: string;
  offeredListingSize: string;
  cashDiffCents: number;
  note?: string;
  status: SwapRequestStatus;
  lastActionById: string;
  counterOffer?: SwapOfferSnapshot | null;
  transactionId?: string | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SwapMessage {
  id: string;
  requestId: string;
  senderId: string;
  senderName: string;
  kind: 'text' | 'counter_offer' | 'status_update';
  body: string;
  cashDiffCents?: number;
  createdAt: string;
}

export type SwapTransactionStage =
  | 'request_accepted'
  | 'shipping_submitted'
  | 'items_dispatched'
  | 'delivery_confirmed'
  | 'completed'
  | 'disputed';

export interface SwapShippingInfo {
  carrier: string;
  trackingNumber: string;
  submittedAt: string;
}

export interface SwapTransaction {
  id: string;
  requestId: string;
  userAId: string;
  userAName: string;
  userBId: string;
  userBName: string;
  listingAId: string;
  listingATitle: string;
  listingAImage: string;
  listingBId: string;
  listingBTitle: string;
  listingBImage: string;
  agreedCashDiffCents: number; // positive = userA (requester) pays userB (owner)
  agreedTerms: string;
  stage: SwapTransactionStage;
  shippingA?: SwapShippingInfo | null;
  shippingB?: SwapShippingInfo | null;
  dispatchedA: boolean;
  dispatchedB: boolean;
  deliveredA: boolean;
  deliveredB: boolean;
  confirmedReceiptA: boolean;
  confirmedReceiptB: boolean;
  disputeReason?: string | null;
  disputeReportedById?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SwapReview {
  id: string;
  transactionId: string;
  reviewerId: string;
  reviewerName: string;
  revieweeId: string;
  rating: number;
  comment: string;
  verifiedSwap: boolean;
  createdAt: string;
}

export interface SwapOwnerSummary {
  userId: string;
  username: string;
  avatarInitials: string;
  averageRating: number;
  reviewCount: number;
  completedSwaps: number;
  reliabilityPercent: number;
  verified: boolean;
}

// ==================================================================
// Shared Community Notifications & Reports
// ==================================================================

export type CommunityNotificationModule = 'battle' | 'swap';

export interface CommunityNotification {
  id: string;
  userId: string;
  module: CommunityNotificationModule;
  type: string;
  title: string;
  message: string;
  entityId?: string;
  read: boolean;
  createdAt: string;
}

export interface CommunityReport {
  id: string;
  module: CommunityNotificationModule;
  targetType: 'battle' | 'battle_entry' | 'swap_listing' | 'swap_transaction' | 'user';
  targetId: string;
  targetLabel: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  status: 'open' | 'reviewed' | 'dismissed' | 'resolved';
  createdAt: string;
}


