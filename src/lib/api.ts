import type {
  AuctionBidRecord,
  AuctionCondition,
  AuctionDashboardData,
  AuctionFilterOptions,
  AuctionListing,
  AuctionNotification,
  AuctionPaymentStatus,
  AuctionReport,
  CartItem,
  Coupon,
  EmailDeliveryInfo,
  Order,
  Product,
  PublicAuctionListing,
  Review,
  UserProfile,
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
};
