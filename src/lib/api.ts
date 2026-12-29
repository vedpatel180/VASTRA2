import type {
  AuctionBidRecord,
  AuctionCondition,
  AuctionDashboardData,
  AuctionFilterOptions,
  AuctionListing,
  AuctionNotification,
  AuctionPaymentStatus,
  AuctionReport,
  BattleDashboardData,
  BattleEntry,
  BattleLeaderboardEntry,
  BattleResultRecord,
  CartItem,
  CommunityNotification,
  CommunityReport,
  Coupon,
  EmailDeliveryInfo,
  FashionBattle,
  Order,
  Product,
  PublicAuctionListing,
  PublicFashionBattle,
  Review,
  RewardBadge,
  SwapCashPreference,
  SwapCondition,
  SwapListing,
  SwapMessage,
  SwapOwnerSummary,
  SwapRequest,
  SwapReview,
  SwapTransaction,
  UserProfile,
  UserReward,
} from '../types';

// Auth bearer token is kept strictly in JS memory (never written to localStorage/sessionStorage)
let authToken: string | null = null;
let adminToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setAdminToken(token: string | null) {
  adminToken = token;
}

export function getAdminToken(): string | null {
  return adminToken;
}

async function request<T>(
  url: string,
  options: RequestInit = {},
  tokenOverride?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);
  const bearer = tokenOverride !== undefined ? tokenOverride : authToken;
  if (bearer) {
    headers.set('Authorization', `Bearer ${bearer}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(url, { ...options, headers });
  const rawText = await response.text();
  let data: Record<string, unknown> = {};
  if (rawText) {
    try {
      const parsed: unknown = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      // Non-JSON response body (e.g. serverless crash or proxy error)
    }
  }
  if (!response.ok) {
    const serverError = typeof data.error === 'string' && data.error.trim() ? data.error.trim() : '';
    if (serverError) {
      throw new Error(serverError);
    }
    if (response.status >= 500) {
      console.warn(`API ${response.status} on ${url}:`, rawText.slice(0, 200));
      throw new Error(`The server is temporarily unavailable (${response.status}). Please try again shortly.`);
    }
    throw new Error(`Request failed (${response.status}). Please try again.`);
  }
  return data as T;
}

export const api = {
  getProducts: () => request<{ products: Product[]; reviews: Review[] }>('/api/products'),
  getProduct: (slug: string) =>
    request<{ product: Product; reviews: Review[]; related: Product[] }>(`/api/products/${encodeURIComponent(slug)}`),
  validateCoupon: (code: string, items: CartItem[]) =>
    request<{
      valid: boolean;
      discountCents: number;
      subtotalCents: number;
      shippingCents: number;
      taxCents: number;
      totalCents: number;
      coupon?: Coupon;
      error?: string;
    }>('/api/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code, items }),
    }),
  createOrder: (payload: {
    idempotencyKey: string;
    customerEmail: string;
    shippingAddress: {
      label: string;
      recipientName: string;
      phone: string;
      line1: string;
      line2?: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
    };
    items: CartItem[];
    couponCode?: string;
    paymentMethod: 'card_sandbox' | 'upi_sandbox' | 'cod';
    notes?: string;
  }) =>
    request<{ order: Order; emailDelivery?: EmailDeliveryInfo }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  trackOrder: (orderNumber: string, email: string) =>
    request<{ order: Order }>('/api/orders/track', {
      method: 'POST',
      body: JSON.stringify({ orderNumber, email }),
    }),
  requestOrderAction: (orderNumber: string, email: string, requestType: 'cancellation' | 'return', reason: string) =>
    request<{ order: Order; emailDelivery?: EmailDeliveryInfo }>('/api/orders/request', {
      method: 'POST',
      body: JSON.stringify({ orderNumber, email, requestType, reason }),
    }),
  resendOrderEmail: (orderNumber: string, email: string) =>
    request<{ emailDelivery: EmailDeliveryInfo }>('/api/orders/resend-email', {
      method: 'POST',
      body: JSON.stringify({ orderNumber, email }),
    }),
  submitReview: (productId: string, payload: { authorName: string; rating: number; title: string; body: string }) =>
    request<{ review: Review }>(`/api/products/${encodeURIComponent(productId)}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  subscribeBackInStock: (productId: string, variantId: string, email: string) =>
    request<{ ok: boolean }>('/api/alerts/back-in-stock', {
      method: 'POST',
      body: JSON.stringify({ productId, variantId, email }),
    }),
  subscribeNewsletter: (email: string) =>
    request<{ ok: boolean }>('/api/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  submitSupport: (payload: { name: string; email: string; subject: string; message: string }) =>
    request<{ ok: boolean; id: string }>('/api/support', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Customer Auth
  register: (payload: { email: string; password: string; fullName: string; phone?: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  loginWithFirebaseIdToken: (idToken: string) =>
    request<{ token: string; user: UserProfile }>('/api/auth/firebase-session', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }),
  getMe: () => request<{ user: UserProfile; orders: Order[] }>('/api/account/me'),
  updateProfile: (payload: {
    fullName: string;
    phone: string;
    notificationOrders: boolean;
    notificationPromos: boolean;
  }) =>
    request<{ user: UserProfile }>('/api/account/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  saveAddress: (payload: {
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
  }) =>
    request<{ user: UserProfile }>('/api/account/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAddress: (addressId: string) =>
    request<{ user: UserProfile }>(`/api/account/addresses/${encodeURIComponent(addressId)}`, {
      method: 'DELETE',
    }),
  syncWishlist: (wishlist: string[]) =>
    request<{ user: UserProfile }>('/api/account/wishlist', {
      method: 'PUT',
      body: JSON.stringify({ wishlist }),
    }),
  deleteAccount: () =>
    request<{ ok: boolean }>('/api/account', {
      method: 'DELETE',
    }),

  // Admin
  getAdminStatus: () =>
    request<{ configured: boolean; mode: 'env_passcode' | 'claimed' | 'claim_required' }>('/api/admin/status', {}, null),
  claimAdmin: (password: string) =>
    request<{ token: string }>('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }, null),
  adminLogin: (password: string) =>
    request<{ token: string }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }, null),
  getAdminOverview: () =>
    request<{
      stats: {
        revenueCents: number;
        orderCount: number;
        customerCount: number;
        productCount: number;
        lowStockCount: number;
        pendingReturns: number;
        openTickets: number;
      };
      revenueByDay: Array<{ date: string; revenue: number; orders: number }>;
      products: Product[];
      orders: Order[];
      coupons: import('../types').Coupon[];
      reviews: Review[];
      returns: import('../types').ReturnRequest[];
      supportRequests: import('../types').SupportRequest[];
      customers: UserProfile[];
      auditLogs: import('../types').AuditLog[];
      lowStockAlerts: Array<{
        productId: string;
        productName: string;
        sku: string;
        variantId: string;
        label: string;
        stock: number;
      }>;
    }>('/api/admin/overview', {}, adminToken),
  adminCreateProduct: (payload: Record<string, unknown>) =>
    request<{ product: Product }>('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, adminToken),
  adminUpdateProduct: (
    productId: string,
    payload: {
      priceCents?: number;
      compareAtCents?: number | null;
      category?: string;
      isFeatured?: boolean;
      isTrending?: boolean;
      isNew?: boolean;
      isSale?: boolean;
    },
  ) =>
    request<{ product: Product }>(`/api/admin/products/${encodeURIComponent(productId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, adminToken),
  adminUpdateStock: (productId: string, variantId: string, stock: number) =>
    request<{ product: Product }>(`/api/admin/products/${encodeURIComponent(productId)}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ variantId, stock }),
    }, adminToken),
  adminUpdateProductDescription: (
    productId: string,
    payload: { description: string; fitNote?: string; tags?: string[] },
  ) =>
    request<{ product: Product }>(`/api/admin/products/${encodeURIComponent(productId)}/description`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, adminToken),
  adminGenerateDescription: (payload: {
    name: string;
    gender: 'women' | 'men' | 'unisex';
    category: string;
    collection: string;
    fabric: string;
    colorName?: string;
    notes?: string;
  }) =>
    request<import('./aiGrounding').ProductDescriptionDraft>('/api/admin/ai-description', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, adminToken),
  adminDeleteProduct: (productId: string) =>
    request<{ ok: boolean }>(`/api/admin/products/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
    }, adminToken),
  adminUpdateOrder: (orderId: string, payload: { orderStatus?: string; trackingNumber?: string; paymentStatus?: string }) =>
    request<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, adminToken),
  adminCreateCoupon: (payload: Record<string, unknown>) =>
    request<{ coupon: import('../types').Coupon }>('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, adminToken),
  adminModerateReview: (reviewId: string, status: 'approved' | 'rejected') =>
    request<{ review: Review }>(`/api/admin/reviews/${encodeURIComponent(reviewId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, adminToken),
  adminUpdateSupport: (id: string, status: 'open' | 'in_progress' | 'resolved') =>
    request<{ ticket: import('../types').SupportRequest }>(`/api/admin/support/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, adminToken),
  adminUpdateReturn: (id: string, status: 'approved' | 'refunded' | 'declined') =>
    request<{ request: import('../types').ReturnRequest }>(`/api/admin/returns/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, adminToken),

  // ------------------------------------------------------------------
  // Auction Marketplace
  // ------------------------------------------------------------------
  getAuctions: (filters?: AuctionFilterOptions) => {
    const params = new URLSearchParams();
    if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.sort) params.set('sort', filters.sort);
    if (filters?.query?.trim()) params.set('q', filters.query.trim());
    if (filters?.minPriceCents != null && filters.minPriceCents > 0) {
      params.set('minPrice', String(Math.round(filters.minPriceCents / 100)));
    }
    if (filters?.maxPriceCents != null && filters.maxPriceCents > 0) {
      params.set('maxPrice', String(Math.round(filters.maxPriceCents / 100)));
    }
    const qs = params.toString();
    return request<{ auctions: PublicAuctionListing[]; serverTime: string }>(
      `/api/auctions${qs ? `?${qs}` : ''}`,
    );
  },
  getAuction: (id: string) =>
    request<{ auction: PublicAuctionListing; bids: AuctionBidRecord[]; serverTime: string }>(
      `/api/auctions/${encodeURIComponent(id)}`,
    ),
  placeBid: (auctionId: string, amountCents: number) =>
    request<{ auction: PublicAuctionListing; bid: AuctionBidRecord; bids: AuctionBidRecord[] }>(
      `/api/auctions/${encodeURIComponent(auctionId)}/bids`,
      {
        method: 'POST',
        body: JSON.stringify({ amountCents }),
      },
    ),
  createAuctionListing: (payload: {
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
    retailPriceCents?: number;
    startingBidCents: number;
    minIncrementCents: number;
    durationHours: number;
    reservePriceCents?: number | null;
  }) =>
    request<{ auction: PublicAuctionListing }>('/api/auctions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reportAuction: (auctionId: string, reason: string) =>
    request<{ report: AuctionReport }>(`/api/auctions/${encodeURIComponent(auctionId)}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  getMyAuctions: () => request<AuctionDashboardData>('/api/account/auctions'),
  payAuction: (
    auctionId: string,
    payload: {
      paymentMethod: 'card_sandbox' | 'upi_sandbox';
      simulateFailure?: boolean;
      shippingAddress: {
        label: string;
        recipientName: string;
        phone: string;
        line1: string;
        line2?: string;
        city: string;
        state: string;
        postalCode: string;
        country: string;
      };
    },
  ) =>
    request<{ auction: PublicAuctionListing; order: Order }>(
      `/api/auctions/${encodeURIComponent(auctionId)}/pay`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  // Notifications
  getNotifications: () =>
    request<{ notifications: AuctionNotification[]; unreadCount: number }>('/api/notifications'),
  markNotificationRead: (id: string) =>
    request<{ notification: AuctionNotification }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
    }),
  markAllNotificationsRead: () =>
    request<{ ok: boolean }>('/api/notifications/read-all', {
      method: 'POST',
    }),

  // Admin: Auctions
  getAdminAuctions: () =>
    request<{
      stats: {
        totalListings: number;
        liveCount: number;
        pendingApprovalCount: number;
        openReportsCount: number;
        totalBids: number;
        settledVolumeCents: number;
      };
      auctions: AuctionListing[];
      bids: AuctionBidRecord[];
      winners: Array<{
        auctionId: string;
        title: string;
        winnerId: string | null | undefined;
        winnerLabel: string | null | undefined;
        winningBidCents: number;
        paymentStatus: AuctionPaymentStatus;
        paymentDeadline?: string | null;
        paymentRef?: string | null;
        orderNumber?: string | null;
      }>;
      reports: AuctionReport[];
      transactions: Order[];
      users: UserProfile[];
    }>('/api/admin/auctions', {}, adminToken),
  adminUpdateAuction: (
    id: string,
    payload: {
      action?: 'approve' | 'reject' | 'remove' | 'edit';
      rejectionReason?: string;
      title?: string;
      description?: string;
      category?: string;
      reservePriceCents?: number | null;
      durationHours?: number;
      paymentStatus?: AuctionPaymentStatus;
    },
  ) =>
    request<{ auction: AuctionListing }>(`/api/admin/auctions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, adminToken),
  adminUpdateAuctionReport: (reportId: string, status: 'open' | 'reviewed' | 'dismissed' | 'resolved') =>
    request<{ report: AuctionReport }>(`/api/admin/auctions/reports/${encodeURIComponent(reportId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, adminToken),
  adminSetUserSuspended: (userId: string, suspended: boolean, reason?: string) =>
    request<{ user: UserProfile }>(`/api/admin/users/${encodeURIComponent(userId)}/suspend`, {
      method: 'PATCH',
      body: JSON.stringify({ suspended, reason }),
    }, adminToken),

  // ==================================================================
  // Fashion Battle
  // ==================================================================
  getBattles: (filters: { category?: string; status?: string; query?: string } = {}) => {
    const params = new URLSearchParams();
    if (filters.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters.query?.trim()) params.set('query', filters.query.trim());
    const qs = params.toString();
    return request<{
      battles: PublicFashionBattle[];
      featured: PublicFashionBattle[];
      live: PublicFashionBattle[];
      upcoming: PublicFashionBattle[];
      endingSoon: PublicFashionBattle[];
      previousWinners: BattleResultRecord[];
      weeklyChampions: BattleLeaderboardEntry[];
      trendingOutfits: Array<{ entry: BattleEntry; battleId: string; battleTitle: string }>;
    }>(`/api/battles${qs ? `?${qs}` : ''}`);
  },
  getBattleLeaderboard: (period: 'daily' | 'weekly' | 'monthly' | 'all_time' = 'weekly') =>
    request<{ period: string; leaderboard: BattleLeaderboardEntry[] }>(
      `/api/battles/leaderboard?period=${encodeURIComponent(period)}`,
    ),
  getBattle: (id: string) =>
    request<{ battle: PublicFashionBattle; result: BattleResultRecord | null }>(
      `/api/battles/${encodeURIComponent(id)}`,
    ),
  voteBattle: (id: string, side: 'A' | 'B') =>
    request<{ battle: PublicFashionBattle; voteId: string }>(`/api/battles/${encodeURIComponent(id)}/vote`, {
      method: 'POST',
      body: JSON.stringify({ side }),
    }),
  submitBattleEntry: (payload: {
    title: string;
    description: string;
    category: string;
    brand?: string;
    theme: string;
    tags?: string[];
    images: string[];
  }) =>
    request<{ entry: BattleEntry }>('/api/battles/entries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMyBattlesDashboard: () => request<BattleDashboardData>('/api/account/battles'),

  // ==================================================================
  // Fashion Swap Zone
  // ==================================================================
  getSwapListings: (filters: {
    category?: string;
    brand?: string;
    size?: string;
    condition?: string;
    availability?: string;
    minValueCents?: number | null;
    maxValueCents?: number | null;
    query?: string;
    sort?: 'recent' | 'value_desc' | 'value_asc';
  } = {}) => {
    const params = new URLSearchParams();
    if (filters.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters.brand?.trim()) params.set('brand', filters.brand.trim());
    if (filters.size && filters.size !== 'all') params.set('size', filters.size);
    if (filters.condition && filters.condition !== 'all') params.set('condition', filters.condition);
    if (filters.availability && filters.availability !== 'all') params.set('availability', filters.availability);
    if (filters.minValueCents != null) params.set('minValueCents', String(filters.minValueCents));
    if (filters.maxValueCents != null) params.set('maxValueCents', String(filters.maxValueCents));
    if (filters.query?.trim()) params.set('query', filters.query.trim());
    if (filters.sort) params.set('sort', filters.sort);
    const qs = params.toString();
    return request<{
      listings: SwapListing[];
      featured: SwapListing[];
      recent: SwapListing[];
      trending: SwapListing[];
    }>(`/api/swaps${qs ? `?${qs}` : ''}`);
  },
  getSwapListingDetail: (id: string) =>
    request<{
      listing: SwapListing;
      ownerSummary: SwapOwnerSummary;
      reviews: SwapReview[];
      isOwner: boolean;
      myAvailableListings: SwapListing[];
    }>(`/api/swaps/${encodeURIComponent(id)}`),
  createSwapListing: (payload: {
    title: string;
    description: string;
    images: string[];
    brand: string;
    category: string;
    size: string;
    condition: SwapCondition;
    originalPriceCents?: number | null;
    estimatedValueCents?: number | null;
    preferredCategories?: string[];
    preferredSizes?: string[];
    cashPreference: SwapCashPreference;
  }) =>
    request<{ listing: SwapListing }>('/api/swaps', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSwapListing: (
    id: string,
    payload: Partial<{
      title: string;
      description: string;
      brand: string;
      category: string;
      size: string;
      condition: SwapCondition;
      estimatedValueCents: number | null;
      preferredCategories: string[];
      preferredSizes: string[];
      cashPreference: SwapCashPreference;
    }>,
  ) =>
    request<{ listing: SwapListing }>(`/api/swaps/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteSwapListing: (id: string) =>
    request<{ ok: boolean }>(`/api/swaps/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  createSwapRequest: (payload: {
    targetListingId: string;
    offeredListingId: string;
    cashDiffCents?: number;
    note?: string;
  }) =>
    request<{ request: SwapRequest }>('/api/swaps/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  respondSwapRequest: (
    id: string,
    payload: {
      action: 'accept' | 'accept_counter' | 'reject' | 'counter' | 'cancel';
      cashDiffCents?: number;
      note?: string;
    },
  ) =>
    request<{ request: SwapRequest; transaction: SwapTransaction | null }>(
      `/api/swaps/requests/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ),
  getSwapMessages: (requestId: string) =>
    request<{ request: SwapRequest; messages: SwapMessage[]; transaction: SwapTransaction | null }>(
      `/api/swaps/requests/${encodeURIComponent(requestId)}/messages`,
    ),
  sendSwapMessage: (requestId: string, body: string) =>
    request<{ message: SwapMessage }>(`/api/swaps/requests/${encodeURIComponent(requestId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),
  getSwapTransaction: (id: string) =>
    request<{ transaction: SwapTransaction; reviews: SwapReview[] }>(
      `/api/swaps/transactions/${encodeURIComponent(id)}`,
    ),
  updateSwapTransaction: (
    id: string,
    payload: {
      action: 'submit_shipping' | 'mark_dispatched' | 'confirm_delivery' | 'confirm_receipt' | 'dispute';
      carrier?: string;
      trackingNumber?: string;
      reason?: string;
    },
  ) =>
    request<{ transaction: SwapTransaction }>(`/api/swaps/transactions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  submitSwapReview: (transactionId: string, payload: { rating: number; comment: string }) =>
    request<{ review: SwapReview }>(`/api/swaps/transactions/${encodeURIComponent(transactionId)}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMySwapsDashboard: () =>
    request<{
      myListings: SwapListing[];
      incomingRequests: SwapRequest[];
      outgoingRequests: SwapRequest[];
      myTransactions: SwapTransaction[];
      reviewsReceived: SwapReview[];
      reviewsGiven: SwapReview[];
      summary: SwapOwnerSummary;
    }>('/api/account/swaps'),

  // Shared Community Notifications & Reports
  getCommunityNotifications: () =>
    request<{ notifications: CommunityNotification[]; unreadCount: number }>('/api/community/notifications'),
  markCommunityNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/api/community/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
    }),
  markAllCommunityNotificationsRead: () =>
    request<{ ok: boolean }>('/api/community/notifications/read-all', {
      method: 'POST',
    }),
  submitCommunityReport: (payload: {
    module: 'battle' | 'swap';
    targetType: 'battle' | 'battle_entry' | 'swap_listing' | 'swap_transaction' | 'user';
    targetId: string;
    targetLabel: string;
    reason: string;
  }) =>
    request<{ report: CommunityReport }>('/api/community/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin: Fashion Battle & Fashion Swap
  getAdminBattles: () =>
    request<{
      battles: FashionBattle[];
      entries: BattleEntry[];
      results: BattleResultRecord[];
      rewards: UserReward[];
      votesCount: number;
      reports: CommunityReport[];
    }>('/api/admin/battles', {}, adminToken),
  adminCreateBattle: (payload: {
    title: string;
    theme: string;
    category: string;
    description: string;
    entryAId: string;
    entryBId: string;
    durationHours: number;
    startsInHours: number;
    featured?: boolean;
  }) =>
    request<{ battle: FashionBattle }>('/api/admin/battles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, adminToken),
  adminModerateBattleEntry: (
    id: string,
    payload: { status: 'approved' | 'rejected' | 'removed'; rejectionReason?: string },
  ) =>
    request<{ entry: BattleEntry }>(`/api/admin/battles/entries/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, adminToken),
  adminFinalizeBattle: (id: string) =>
    request<{ battle: FashionBattle; result: BattleResultRecord }>(
      `/api/admin/battles/${encodeURIComponent(id)}/finalize`,
      { method: 'POST' },
      adminToken,
    ),
  adminIssueBattleRewards: (
    id: string,
    payload: { badge?: RewardBadge; points?: number; couponPercent?: number } = {},
  ) =>
    request<{ battle: FashionBattle; rewards: UserReward[] }>(
      `/api/admin/battles/${encodeURIComponent(id)}/rewards`,
      { method: 'POST', body: JSON.stringify(payload) },
      adminToken,
    ),
  adminUpdateCommunityReport: (id: string, status: 'open' | 'reviewed' | 'dismissed' | 'resolved') =>
    request<{ report: CommunityReport }>(`/api/admin/community/reports/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, adminToken),
  getAdminSwaps: () =>
    request<{
      listings: SwapListing[];
      requests: SwapRequest[];
      transactions: SwapTransaction[];
      reviews: SwapReview[];
      reports: CommunityReport[];
    }>('/api/admin/swaps', {}, adminToken),
  adminModerateSwapListing: (
    id: string,
    payload: { status: 'available' | 'rejected' | 'removed'; rejectionReason?: string; featured?: boolean },
  ) =>
    request<{ listing: SwapListing }>(`/api/admin/swaps/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, adminToken),
  adminResolveSwapDispute: (
    id: string,
    payload: { resolution: 'complete_swap' | 'cancel_and_release'; note?: string },
  ) =>
    request<{ transaction: SwapTransaction }>(`/api/admin/swaps/transactions/${encodeURIComponent(id)}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, adminToken),
};
