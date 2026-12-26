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
