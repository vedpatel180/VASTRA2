import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';

dns.setDefaultResultOrder('ipv4first');
import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  constantTimeEqual,
  extractBearerToken,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type SessionPayload,
} from './server/auth.ts';
import {
  addAuditLog,
  loadStore,
  saveStore,
  toPublicProfile,
} from './server/store.ts';
import { isSmtpConfigured, sendOrderActionEmail, sendOrderConfirmationEmail } from './server/email.ts';
import { firebaseAdminAuth, FirebaseTokenError } from './server/firebase-admin.ts';
import {
  AiBackendError,
  runCatalogChatAi,
  runProductDescriptionAi,
  runReviewSummaryAi,
  runVisualSearchAi,
  runWardrobeTagAi,
  sanitizeOwnerKey,
} from './server/ai.ts';
import { getSupabaseStatus, isSupabaseConfigured } from './server/supabase.ts';
import {
  syncBackInStockToSupabase,
  syncCatalogToSupabase,
  syncNewsletterToSupabase,
  syncOrderToSupabase,
  syncReviewToSupabase,
  syncSupportToSupabase,
} from './server/supabase-sync.ts';
import {
  calculateOrderTotals,
  getLowStockVariants,
  getRelatedProducts,
} from './src/lib/commerce.ts';
import { registerAuctionRoutes } from './server/auctions.ts';
import { registerFashionBattleRoutes } from './server/fashion-battle.ts';
import { registerFashionSwapRoutes } from './server/fashion-swap.ts';
import type { Order, OrderItem, Product, Review } from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.set('etag', 'weak');
app.use(compression({ threshold: 1024 }));
const defaultJsonParser = express.json({ limit: '1mb' });
const aiPhotoJsonParser = express.json({ limit: '6mb' });
app.use((req, res, next) => {
  if (req.path === '/api/ai/visual-search' || req.path === '/api/ai/wardrobe-tag') {
    aiPhotoJsonParser(req, res, next);
    return;
  }
  defaultJsonParser(req, res, next);
});

// Security headers (iframe-safe for AI Studio preview: no X-Frame-Options: DENY)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Simple bounded in-memory rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      if (rateBuckets.size > 5000) {
        for (const [k, v] of rateBuckets.entries()) {
          if (v.resetAt <= now) rateBuckets.delete(k);
        }
        if (rateBuckets.size > 5000) {
          const oldest = rateBuckets.keys().next().value;
          if (oldest) rateBuckets.delete(oldest);
        }
      }
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function requireUser(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req.headers.authorization);
  const payload = token ? verifySessionToken(token) : null;
  if (!payload || payload.role !== 'customer') {
    res.status(401).json({ error: 'Please sign in to access your account.' });
    return;
  }
  req.session = payload;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req.headers.authorization);
  const payload = token ? verifySessionToken(token) : null;
  if (!payload || payload.role !== 'admin') {
    res.status(403).json({ error: 'Administrator authorization required.' });
    return;
  }
  req.session = payload;
  next();
}

function extractOptionalUser(req: Request): SessionPayload | null {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) return null;
  return verifySessionToken(token);
}

function sanitizeImageUrl(url: string): string {
  const trimmed = url.trim();
  if (/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/src/assets/images/')) {
    return trimmed.replace('/src/assets/images/', '/images/');
  }
  if (trimmed.startsWith('src/assets/images/')) {
    return `/${trimmed.replace('src/assets/images/', 'images/')}`;
  }
  if (trimmed.startsWith('public/images/')) {
    return trimmed.replace(/^public/, '');
  }
  if (trimmed.startsWith('images/')) {
    return `/${trimmed}`;
  }
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    // invalid URL
  }
  return '/images/product_cashmere_overcoat_1798097181092.jpg';
}

// Validation schemas
const cartItemSchema = z.object({
  productId: z.string().min(1).max(120),
  variantId: z.string().min(1).max(120),
  quantity: z.number().int().min(1).max(20),
});

const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  recipientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(30),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(1).max(80),
  postalCode: z.string().trim().min(3).max(24),
  country: z.string().trim().min(2).max(80).default('United States'),
  isDefault: z.boolean().optional(),
});

// ------------------------------------------------------------------
// Health & Public Storefront Routes
// ------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    brand: 'VASTRA',
    persistenceMode: isSupabaseConfigured() ? 'supabase' : 'local_store',
    paymentMode: process.env.PAYMENT_MODE === 'live' ? 'live' : 'sandbox',
    emailConfigured: isSmtpConfigured(),
    supabase: getSupabaseStatus(),
  });
});

app.get('/api/products', (_req, res) => {
  const store = loadStore();
  const products = store.products.filter((p) => p.active);
  const reviews = store.reviews.filter((r) => r.status === 'approved');
  res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
  res.json({ products, reviews });
});

app.get('/api/products/:slug', (req, res) => {
  const store = loadStore();
  const key = req.params.slug;
  const product = store.products.find((p) => p.active && (p.slug === key || p.id === key));
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const reviews = store.reviews.filter((r) => r.productId === product.id && r.status === 'approved');
  const related = getRelatedProducts(product, store.products, 3);
  res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
  res.json({ product, reviews, related });
});

app.post('/api/coupons/validate', (req, res) => {
  const parsed = z
    .object({
      code: z.string().trim().min(1).max(40),
      items: z.array(cartItemSchema).max(50),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coupon validation request.' });
    return;
  }
  const store = loadStore();
  const totals = calculateOrderTotals(parsed.data.items, store.products, parsed.data.code, store.coupons);
  res.json({
    valid: Boolean(totals.appliedCoupon),
    discountCents: totals.discountCents,
    subtotalCents: totals.subtotalCents,
    shippingCents: totals.shippingCents,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
    coupon: totals.appliedCoupon
      ? {
          code: totals.appliedCoupon.code,
          description: totals.appliedCoupon.description,
          discountType: totals.appliedCoupon.discountType,
          discountValue: totals.appliedCoupon.discountValue,
          minOrderCents: totals.appliedCoupon.minOrderCents,
          maxDiscountCents: totals.appliedCoupon.maxDiscountCents,
          active: totals.appliedCoupon.active,
          usageCount: totals.appliedCoupon.usageCount,
        }
      : undefined,
    error: totals.couponError ?? undefined,
  });
});

// Authoritative server-side order creation with idempotency and inventory check
app.post('/api/orders', rateLimit(20, 60_000), async (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      idempotencyKey: z.string().trim().min(6).max(100),
      customerEmail: z.string().trim().email().max(180),
      shippingAddress: addressSchema,
      items: z.array(cartItemSchema).min(1).max(50),
      couponCode: z.string().trim().max(40).optional(),
      paymentMethod: z.enum(['card_sandbox', 'upi_sandbox', 'cod']),
      notes: z.string().trim().max(500).optional().default(''),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required shipping and payment fields.' });
    return;
  }

  const store = loadStore();
  // Prevent duplicate orders using idempotency key
  const existing = store.orders.find((o) => o.idempotencyKey === parsed.data.idempotencyKey);
  if (existing) {
    res.json({ order: existing });
    return;
  }

  // Validate products and stock atomically
  const orderItems: OrderItem[] = [];
  for (const reqItem of parsed.data.items) {
    const product = store.products.find((p) => p.id === reqItem.productId && p.active);
    if (!product) {
      res.status(400).json({ error: 'One or more items in your bag are no longer available.' });
      return;
    }
    const variant = product.variants.find((v) => v.id === reqItem.variantId);
    if (!variant) {
      res.status(400).json({ error: `Selected option for ${product.name} was not found.` });
      return;
    }
    if (variant.stock < reqItem.quantity) {
      res.status(409).json({
        error: `Only ${variant.stock} left in stock for ${product.name} (${variant.colorName} / ${variant.size}).`,
      });
      return;
    }
    orderItems.push({
      productId: product.id,
      variantId: variant.id,
      productName: product.name,
      colorName: variant.colorName,
      size: variant.size,
      image: product.images[0] || '',
      objectPosition: product.objectPosition,
      unitPriceCents: product.priceCents,
      quantity: reqItem.quantity,
    });
  }

  // Authoritative pricing calculation
  const totals = calculateOrderTotals(
    parsed.data.items,
    store.products,
    parsed.data.couponCode,
    store.coupons,
  );
  if (parsed.data.couponCode?.trim() && !totals.appliedCoupon) {
    res.status(400).json({ error: totals.couponError || 'Invalid coupon code.' });
    return;
  }

  // Decrement stock & increment coupon usage
  for (const item of orderItems) {
    const product = store.products.find((p) => p.id === item.productId);
    const variant = product?.variants.find((v) => v.id === item.variantId);
    if (variant) variant.stock = Math.max(0, variant.stock - item.quantity);
  }
  if (totals.appliedCoupon) {
    const coupon = store.coupons.find((c) => c.code === totals.appliedCoupon!.code);
    if (coupon) coupon.usageCount += 1;
  }

  // Attach userId only if verified bearer token belongs to a customer
  const token = extractBearerToken(req.headers.authorization);
  const session = token ? verifySessionToken(token) : null;
  const userId = session && session.role === 'customer' ? session.sub : null;

  const orderNumber = `VTR-${store.orderCounter++}`;
  const now = new Date().toISOString();
  const isCod = parsed.data.paymentMethod === 'cod';
  const order: Order = {
    id: `ord-${crypto.randomUUID()}`,
    orderNumber,
    idempotencyKey: parsed.data.idempotencyKey,
    userId,
    customerEmail: parsed.data.customerEmail.toLowerCase(),
    shippingAddress: {
      label: parsed.data.shippingAddress.label,
      recipientName: parsed.data.shippingAddress.recipientName,
      phone: parsed.data.shippingAddress.phone,
      line1: parsed.data.shippingAddress.line1,
      line2: parsed.data.shippingAddress.line2,
      city: parsed.data.shippingAddress.city,
      state: parsed.data.shippingAddress.state,
      postalCode: parsed.data.shippingAddress.postalCode,
      country: parsed.data.shippingAddress.country,
    },
    items: orderItems,
    subtotalCents: totals.subtotalCents,
    discountCents: totals.discountCents,
    shippingCents: totals.shippingCents,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
    couponCode: totals.appliedCoupon?.code ?? null,
    paymentMethod: parsed.data.paymentMethod,
    paymentStatus: isCod ? 'cod_due' : 'paid_sandbox',
    paymentRef: isCod ? `cod_${orderNumber}` : `sbx_${crypto.randomBytes(4).toString('hex')}`,
    orderStatus: 'confirmed',
    notes: parsed.data.notes,
    createdAt: now,
    updatedAt: now,
  };

  store.orders.unshift(order);
  addAuditLog(
    store,
    order.customerEmail,
    'Order Placed',
    'order',
    order.orderNumber,
    `${order.items.length} item(s) · $${(order.totalCents / 100).toFixed(2)} (${order.paymentMethod})`,
  );

  // Determine registered email recipient(s): always notify order email, plus signed-in account email if distinct
  const registeredRecipients = Array.from(
    new Set(
      [order.customerEmail, session?.role === 'customer' ? session.email.toLowerCase() : ''].filter(Boolean),
    ),
  );
  const recipientTo = registeredRecipients.join(', ');
  const dispatch = await sendOrderConfirmationEmail(order, recipientTo);
  addAuditLog(
    store,
    recipientTo,
    dispatch.sent
      ? 'Order Email Sent'
      : dispatch.errorCode
        ? `Order Email Fallback (${dispatch.errorCode})`
        : 'Order Email Queued (SMTP unset)',
    'email',
    order.orderNumber,
    dispatch.note,
  );

  saveStore(store);
  void syncOrderToSupabase(order, store.products);

  res.status(201).json({
    order,
    emailDelivery: {
      sent: dispatch.sent,
      mode: dispatch.mode,
      to: dispatch.to,
      subject: dispatch.subject,
      note: dispatch.note,
      errorCode: dispatch.errorCode,
    },
  });
});

app.post('/api/orders/track', rateLimit(30, 60_000), (req, res) => {
  const parsed = z
    .object({
      orderNumber: z.string().trim().min(4).max(40),
      email: z.string().trim().email().max(180),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid order number and email address.' });
    return;
  }
  const store = loadStore();
  const order = store.orders.find(
    (o) =>
      o.orderNumber.toUpperCase() === parsed.data.orderNumber.toUpperCase() &&
      o.customerEmail.toLowerCase() === parsed.data.email.toLowerCase(),
  );
  if (!order) {
    res.status(404).json({ error: 'No matching order found for that number and email.' });
    return;
  }
  res.json({ order });
});

app.post('/api/orders/resend-email', rateLimit(10, 60_000), async (req, res) => {
  const parsed = z
    .object({
      orderNumber: z.string().trim().min(4).max(40),
      email: z.string().trim().email().max(180),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid order number and email address.' });
    return;
  }
  const store = loadStore();
  const order = store.orders.find(
    (o) =>
      o.orderNumber.toUpperCase() === parsed.data.orderNumber.toUpperCase() &&
      o.customerEmail.toLowerCase() === parsed.data.email.toLowerCase(),
  );
  if (!order) {
    res.status(404).json({ error: 'No matching order found for that number and email.' });
    return;
  }
  const token = extractBearerToken(req.headers.authorization);
  const session = token ? verifySessionToken(token) : null;
  const registeredRecipients = Array.from(
    new Set(
      [order.customerEmail, session?.role === 'customer' ? session.email.toLowerCase() : ''].filter(Boolean),
    ),
  );
  const recipientTo = registeredRecipients.join(', ');
  const dispatch = await sendOrderConfirmationEmail(order, recipientTo);
  addAuditLog(
    store,
    recipientTo,
    dispatch.sent
      ? 'Order Email Resent'
      : dispatch.errorCode
        ? `Order Email Resend Fallback (${dispatch.errorCode})`
        : 'Order Email Resend Queued (SMTP unset)',
    'email',
    order.orderNumber,
    dispatch.note,
  );
  saveStore(store);

  res.json({
    emailDelivery: {
      sent: dispatch.sent,
      mode: dispatch.mode,
      to: dispatch.to,
      subject: dispatch.subject,
      note: dispatch.note,
      errorCode: dispatch.errorCode,
    },
  });
});

app.post('/api/orders/request', rateLimit(15, 60_000), async (req, res) => {
  const parsed = z
    .object({
      orderNumber: z.string().trim().min(4).max(40),
      email: z.string().trim().email().max(180),
      requestType: z.enum(['cancellation', 'return']),
      reason: z.string().trim().min(5).max(500),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid reason (at least 5 characters).' });
    return;
  }
  const store = loadStore();
  const order = store.orders.find(
    (o) =>
      o.orderNumber.toUpperCase() === parsed.data.orderNumber.toUpperCase() &&
      o.customerEmail.toLowerCase() === parsed.data.email.toLowerCase(),
  );
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (['cancelled', 'returned'].includes(order.orderStatus)) {
    res.status(400).json({ error: `This order is already ${order.orderStatus}.` });
    return;
  }
  if (['cancellation_requested', 'return_requested'].includes(order.orderStatus)) {
    res.status(400).json({ error: 'A cancellation or return request is already active for this order.' });
    return;
  }
  if (parsed.data.requestType === 'cancellation' && ['shipped', 'delivered'].includes(order.orderStatus)) {
    res.status(400).json({ error: 'Shipped or delivered orders require a return request instead.' });
    return;
  }
  order.orderStatus =
    parsed.data.requestType === 'cancellation' ? 'cancellation_requested' : 'return_requested';
  order.updatedAt = new Date().toISOString();
  store.returns.unshift({
    id: `ret-${crypto.randomUUID()}`,
    orderId: order.id,
    orderNumber: order.orderNumber,
    customerEmail: order.customerEmail,
    requestType: parsed.data.requestType,
    reason: parsed.data.reason,
    status: 'requested',
    createdAt: order.updatedAt,
  });
  addAuditLog(
    store,
    order.customerEmail,
    `${parsed.data.requestType === 'cancellation' ? 'Cancellation' : 'Return'} Requested`,
    'order',
    order.orderNumber,
    parsed.data.reason,
  );
  saveStore(store);

  const dispatch = await sendOrderActionEmail(
    order,
    parsed.data.requestType,
    parsed.data.reason,
    order.customerEmail,
  );
  const { previewHtml: _omit, ...emailDelivery } = dispatch;
  res.json({ order, emailDelivery });
});

app.post('/api/products/:productId/reviews', rateLimit(10, 60_000), (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      authorName: z.string().trim().min(2).max(80),
      rating: z.number().int().min(1).max(5),
      title: z.string().trim().min(2).max(120),
      body: z.string().trim().min(10).max(1000),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all review fields (minimum 10 characters).' });
    return;
  }
  const store = loadStore();
  const product = store.products.find((p) => p.id === req.params.productId && p.active);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const token = extractBearerToken(req.headers.authorization);
  const session = token ? verifySessionToken(token) : null;
  const verifiedPurchase = Boolean(
    session &&
      store.orders.some(
        (o) =>
          (o.userId === session.sub ||
            (session.email && o.customerEmail.toLowerCase() === session.email.toLowerCase())) &&
          o.items.some((i) => i.productId === product.id),
      ),
  );
  const review: Review = {
    id: `rev-${crypto.randomUUID()}`,
    productId: product.id,
    authorName: parsed.data.authorName,
    userId: session?.sub ?? null,
    rating: parsed.data.rating,
    title: parsed.data.title,
    body: parsed.data.body,
    status: 'approved',
    verifiedPurchase,
    createdAt: new Date().toISOString(),
  };
  store.reviews.unshift(review);
  saveStore(store);
  void syncReviewToSupabase(review);
  res.status(201).json({ review });
});

app.post('/api/alerts/back-in-stock', rateLimit(20, 60_000), (req, res) => {
  const parsed = z
    .object({
      productId: z.string().min(1),
      variantId: z.string().min(1),
      email: z.string().trim().email().max(180),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  const store = loadStore();
  const exists = store.backInStock.some(
    (b) => b.variantId === parsed.data.variantId && b.email.toLowerCase() === parsed.data.email.toLowerCase(),
  );
  if (!exists) {
    store.backInStock.push({
      id: `bis-${crypto.randomUUID()}`,
      productId: parsed.data.productId,
      variantId: parsed.data.variantId,
      email: parsed.data.email.toLowerCase(),
      createdAt: new Date().toISOString(),
    });
    saveStore(store);
    void syncBackInStockToSupabase(parsed.data.productId, parsed.data.variantId, parsed.data.email.toLowerCase());
  }
  res.json({ ok: true });
});

app.post('/api/newsletter', rateLimit(15, 60_000), (req, res) => {
  const parsed = z.object({ email: z.string().trim().email().max(180) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  const store = loadStore();
  const email = parsed.data.email.toLowerCase();
  if (!store.newsletter.some((n) => n.email === email)) {
    store.newsletter.push({ email, consentAt: new Date().toISOString() });
    saveStore(store);
    void syncNewsletterToSupabase(email);
  }
  res.json({ ok: true });
});

app.post('/api/support', rateLimit(10, 60_000), (req, res) => {
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().email().max(180),
      subject: z.string().trim().min(3).max(160),
      message: z.string().trim().min(10).max(2000),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete every field in the inquiry form.' });
    return;
  }
  const store = loadStore();
  const id = `sup-${crypto.randomUUID().slice(0, 8)}`;
  const ticket = {
    id,
    ...parsed.data,
    status: 'open' as const,
    createdAt: new Date().toISOString(),
  };
  store.supportRequests.unshift(ticket);
  saveStore(store);
  void syncSupportToSupabase(ticket);
  res.status(201).json({ ok: true, id });
});

// ------------------------------------------------------------------
// Customer Auth & Account Management Routes
// ------------------------------------------------------------------
app.post('/api/auth/register', rateLimit(10, 60_000), (req, res) => {
  const parsed = z
    .object({
      email: z.string().trim().email().max(180),
      password: z.string().min(8).max(128),
      fullName: z.string().trim().min(2).max(120),
      phone: z.string().trim().max(30).optional().default(''),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid email, name, and password (8+ characters).' });
    return;
  }
  const store = loadStore();
  const email = parsed.data.email.toLowerCase();
  if (store.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const user = {
    id: `usr-${crypto.randomUUID()}`,
    email,
    passwordHash: hashPassword(parsed.data.password),
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    role: 'customer' as const,
    emailVerified: false,
    notificationOrders: true,
    notificationPromos: false,
    addresses: [],
    wishlist: [],
    cart: [],
    createdAt: new Date().toISOString(),
  };
  store.users.unshift(user);
  saveStore(store);

  const token = signSessionToken({ sub: user.id, email: user.email, role: 'customer' });
  res.status(201).json({ token, user: toPublicProfile(user) });
});

app.post('/api/auth/login', rateLimit(15, 60_000), (req, res) => {
  const parsed = z
    .object({
      email: z.string().trim().email().max(180),
      password: z.string().min(1).max(128),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter your email and password.' });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.email === parsed.data.email.toLowerCase());
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const token = signSessionToken({ sub: user.id, email: user.email, role: 'customer' });
  res.json({ token, user: toPublicProfile(user) });
});

app.post('/api/auth/firebase-session', rateLimit(20, 60_000), async (req, res) => {
  const parsed = z.object({ idToken: z.string().min(20).max(8000) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Missing Firebase ID token.' });
    return;
  }
  try {
    const decoded = await firebaseAdminAuth.verifyIdToken(parsed.data.idToken);
    const email = decoded.email?.toLowerCase() || '';
    const phoneNumber = decoded.phone_number?.trim() || '';
    if (!email && !phoneNumber) {
      res.status(400).json({ error: 'Firebase account did not return an email or phone number.' });
      return;
    }

    const store = loadStore();
    const normalizedPhoneDigits = phoneNumber.replace(/\D/g, '');
    const phonesMatch = (storedPhone: string) => {
      if (!storedPhone) return false;
      if (storedPhone === phoneNumber) return true;
      const storedDigits = storedPhone.replace(/\D/g, '');
      if (storedDigits.length < 10 || normalizedPhoneDigits.length < 10) return false;
      if (storedDigits === normalizedPhoneDigits) return true;
      if (storedDigits.length === 10 && normalizedPhoneDigits.endsWith(storedDigits)) return true;
      if (normalizedPhoneDigits.length === 10 && storedDigits.endsWith(normalizedPhoneDigits)) return true;
      return false;
    };
    let user = email
      ? store.users.find((u) => u.email === email)
      : store.users.find((u) => phonesMatch(u.phone));

    if (!user) {
      const displayName =
        decoded.name ||
        (email ? email.split('@')[0] : `Client ${normalizedPhoneDigits.slice(-4)}`) ||
        'Client';
      user = {
        id: `usr-${crypto.randomUUID()}`,
        email,
        passwordHash: '',
        fullName: displayName,
        phone: phoneNumber,
        role: 'customer',
        emailVerified: Boolean(email && decoded.email_verified),
        notificationOrders: true,
        notificationPromos: false,
        addresses: [],
        wishlist: [],
        cart: [],
        createdAt: new Date().toISOString(),
      };
      store.users.unshift(user);
      saveStore(store);
    } else if (email && decoded.email_verified && !user.emailVerified) {
      user.emailVerified = true;
      saveStore(store);
    } else if (!email && phoneNumber && user.phone !== phoneNumber) {
      user.phone = phoneNumber;
      saveStore(store);
    }

    const token = signSessionToken({ sub: user.id, email: user.email, role: 'customer' });
    res.json({ token, user: toPublicProfile(user) });
  } catch (err) {
    console.error('Firebase token verification failed:', err);
    if (err instanceof FirebaseTokenError && err.isTransient) {
      res.status(503).json({ error: err.message });
      return;
    }
    res.status(401).json({ error: 'Invalid or expired sign-in token.' });
  }
});

app.get('/api/account/me', requireUser, (req: AuthedRequest, res) => {
  const store = loadStore();
  const user = store.users.find((u) => u.id === req.session!.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const orders = store.orders.filter(
    (o) =>
      o.userId === user.id ||
      (user.email && o.customerEmail.toLowerCase() === user.email.toLowerCase()),
  );
  res.json({ user: toPublicProfile(user), orders });
});

app.put('/api/account/profile', requireUser, (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      fullName: z.string().trim().min(2).max(120),
      phone: z.string().trim().max(30),
      notificationOrders: z.boolean(),
      notificationPromos: z.boolean(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile details.' });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.id === req.session!.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  user.fullName = parsed.data.fullName;
  user.phone = parsed.data.phone;
  user.notificationOrders = parsed.data.notificationOrders;
  user.notificationPromos = parsed.data.notificationPromos;
  saveStore(store);
  res.json({ user: toPublicProfile(user) });
});

app.post('/api/account/addresses', requireUser, (req: AuthedRequest, res) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required address fields.' });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.id === req.session!.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  if (parsed.data.isDefault) {
    user.addresses.forEach((a) => {
      a.isDefault = false;
    });
  }
  user.addresses.push({
    id: `addr-${crypto.randomUUID().slice(0, 8)}`,
    ...parsed.data,
    isDefault: parsed.data.isDefault || user.addresses.length === 0,
  });
  saveStore(store);
  res.status(201).json({ user: toPublicProfile(user) });
});

app.delete('/api/account/addresses/:addressId', requireUser, (req: AuthedRequest, res) => {
  const store = loadStore();
  const user = store.users.find((u) => u.id === req.session!.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  user.addresses = user.addresses.filter((a) => a.id !== req.params.addressId);
  saveStore(store);
  res.json({ user: toPublicProfile(user) });
});

app.put('/api/account/wishlist', requireUser, (req: AuthedRequest, res) => {
  const parsed = z.object({ wishlist: z.array(z.string().max(120)).max(200) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid wishlist update.' });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.id === req.session!.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  user.wishlist = Array.from(new Set(parsed.data.wishlist));
  saveStore(store);
  res.json({ user: toPublicProfile(user) });
});

app.delete('/api/account', requireUser, (req: AuthedRequest, res) => {
  const store = loadStore();
  store.users = store.users.filter((u) => u.id !== req.session!.sub);
  saveStore(store);
  res.json({ ok: true });
});

// ------------------------------------------------------------------
// Admin Authentication (First-Run Claim or ADMIN_PASSCODE env var) & Routes
// ------------------------------------------------------------------
app.get('/api/admin/status', (_req, res) => {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    res.json({ configured: true, mode: 'env_passcode' });
    return;
  }
  const store = loadStore();
  if (store.adminCredentialHash) {
    res.json({ configured: true, mode: 'claimed' });
    return;
  }
  res.json({ configured: false, mode: 'claim_required' });
});

app.post('/api/admin/claim', rateLimit(10, 60_000), (req, res) => {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    res.status(403).json({ error: 'Admin access is already configured via environment secret.' });
    return;
  }
  const store = loadStore();
  if (store.adminCredentialHash) {
    res.status(403).json({ error: 'Admin password has already been claimed. Please sign in.' });
    return;
  }
  const parsed = z.object({ password: z.string().min(8).max(128) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Choose an admin password of at least 8 characters.' });
    return;
  }
  store.adminCredentialHash = hashPassword(parsed.data.password);
  addAuditLog(store, 'admin@vastra', 'Admin Credential Claimed', 'security', 'admin', 'First-run admin password configured.');
  saveStore(store);
  const token = signSessionToken({ sub: 'admin', email: 'admin@vastra', role: 'admin' }, 60 * 60 * 12);
  res.status(201).json({ token });
});

app.post('/api/admin/login', rateLimit(10, 60_000), (req, res) => {
  const parsed = z.object({ password: z.string().min(1).max(128) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter the admin password.' });
    return;
  }
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  const store = loadStore();

  let valid = false;
  if (envPasscode) {
    valid = constantTimeEqual(parsed.data.password, envPasscode);
  } else if (store.adminCredentialHash) {
    valid = verifyPassword(parsed.data.password, store.adminCredentialHash);
  } else {
    res.status(409).json({ error: 'Admin password has not been configured yet.' });
    return;
  }

  if (!valid) {
    res.status(401).json({ error: 'Incorrect administrator password.' });
    return;
  }
  const token = signSessionToken({ sub: 'admin', email: 'admin@vastra', role: 'admin' }, 60 * 60 * 12);
  res.json({ token });
});

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const store = loadStore();
  const revenueCents = store.orders
    .filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'returned')
    .reduce((sum, o) => sum + o.totalCents, 0);
  const lowStockAlerts = getLowStockVariants(store.products);

  // Group revenue by date for chart
  const bucketMap = new Map<string, { revenue: number; orders: number }>();
  for (const order of store.orders) {
    const dateKey = order.createdAt.slice(0, 10);
    const prev = bucketMap.get(dateKey) ?? { revenue: 0, orders: 0 };
    bucketMap.set(dateKey, {
      revenue: prev.revenue + Math.round(order.totalCents / 100),
      orders: prev.orders + 1,
    });
  }
  const revenueByDay = Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, data]) => ({ date, ...data }));

  res.json({
    stats: {
      revenueCents,
      orderCount: store.orders.length,
      customerCount: store.users.length,
      productCount: store.products.filter((p) => p.active).length,
      lowStockCount: lowStockAlerts.length,
      pendingReturns: store.returns.filter((r) => r.status === 'requested').length,
      openTickets: store.supportRequests.filter((t) => t.status !== 'resolved').length,
    },
    revenueByDay,
    products: store.products,
    orders: store.orders,
    coupons: store.coupons,
    reviews: store.reviews,
    returns: store.returns,
    supportRequests: store.supportRequests,
    customers: store.users.map(toPublicProfile),
    auditLogs: store.auditLogs,
    lowStockAlerts,
  });
});

app.post('/api/admin/products', requireAdmin, (req, res) => {
  const parsed = z
    .object({
      name: z.string().trim().min(3).max(120),
      sku: z.string().trim().min(3).max(40),
      gender: z.enum(['women', 'men', 'unisex']),
      category: z.string().trim().min(2).max(50),
      collection: z.string().trim().min(2).max(80),
      priceCents: z.number().int().min(100).max(5_000_000),
      compareAtCents: z.number().int().min(100).max(5_000_000).nullable().optional(),
      description: z.string().trim().min(10).max(1200),
      fabric: z.string().trim().min(3).max(200),
      care: z.string().trim().min(3).max(200).default('Dry clean only'),
      origin: z.string().trim().min(2).max(100).default('Made in Italy'),
      fitNote: z.string().trim().min(2).max(200).default('Tailored architectural fit.'),
      image: z.string().trim().min(1).max(450_000),
      colorName: z.string().trim().min(2).max(40).default('Charcoal'),
      colorHex: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).default('#2C2B29'),
      sizes: z.array(z.string().trim().min(1).max(10)).min(1).max(10).default(['S', 'M', 'L']),
      initialStock: z.number().int().min(0).max(1000).default(10),
      isNew: z.boolean().optional().default(true),
      isTrending: z.boolean().optional().default(false),
      isFeatured: z.boolean().optional().default(false),
      isSale: z.boolean().optional().default(false),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid product fields (title, SKU, price, category, fabric, image, and 10+ char description).' });
    return;
  }
  const store = loadStore();
  const normalizedSku = parsed.data.sku.toUpperCase();
  if (store.products.some((p) => p.active && p.sku.toUpperCase() === normalizedSku)) {
    res.status(409).json({ error: `A product with SKU ${normalizedSku} already exists.` });
    return;
  }
  const id = `vtr-${crypto.randomUUID().slice(0, 8)}`;
  const slug = `${parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${id.slice(-4)}`;
  const compareAtCents =
    parsed.data.compareAtCents && parsed.data.compareAtCents > parsed.data.priceCents
      ? parsed.data.compareAtCents
      : null;
  const uniqueSizes = Array.from(new Set(parsed.data.sizes.map((s) => s.trim()).filter(Boolean)));
  const product: Product = {
    id,
    slug,
    sku: normalizedSku,
    name: parsed.data.name,
    gender: parsed.data.gender,
    category: parsed.data.category,
    collection: parsed.data.collection,
    priceCents: parsed.data.priceCents,
    compareAtCents,
    description: parsed.data.description,
    fabric: parsed.data.fabric,
    care: parsed.data.care,
    origin: parsed.data.origin,
    fitNote: parsed.data.fitNote,
    images: [sanitizeImageUrl(parsed.data.image)],
    objectPosition:
      parsed.data.category === 'Accessories' || parsed.data.category === 'Footwear' ? '50% 50%' : '50% 18%',
    tags: [
      parsed.data.category.toLowerCase(),
      parsed.data.collection.toLowerCase(),
      parsed.data.gender,
      parsed.data.colorName.toLowerCase(),
    ],
    isNew: parsed.data.isNew,
    isTrending: parsed.data.isTrending,
    isFeatured: parsed.data.isFeatured,
    isSale: parsed.data.isSale || Boolean(compareAtCents),
    active: true,
    createdAt: new Date().toISOString(),
    variants: (uniqueSizes.length > 0 ? uniqueSizes : ['S', 'M', 'L']).map((size) => ({
      id: `${id}-${size.toLowerCase().replace(/[^a-z0-9]+/g, '')}`,
      colorName: parsed.data.colorName,
      colorHex: parsed.data.colorHex.toUpperCase(),
      size,
      stock: parsed.data.initialStock,
      lowStockThreshold: 4,
    })),
  };
  store.products.unshift(product);
  addAuditLog(store, 'admin@vastra', 'Product Created', 'product', product.sku, `Created ${product.name}`);
  saveStore(store);
  res.status(201).json({ product });
});

app.patch('/api/admin/products/:productId', requireAdmin, (req, res) => {
  const parsed = z
    .object({
      priceCents: z.number().int().min(100).max(5_000_000).optional(),
      compareAtCents: z.number().int().min(100).max(5_000_000).nullable().optional(),
      category: z.string().trim().min(2).max(50).optional(),
      isFeatured: z.boolean().optional(),
      isTrending: z.boolean().optional(),
      isNew: z.boolean().optional(),
      isSale: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid product update payload.' });
    return;
  }
  const store = loadStore();
  const product = store.products.find((p) => p.id === req.params.productId);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (parsed.data.priceCents !== undefined) product.priceCents = parsed.data.priceCents;
  if (parsed.data.compareAtCents !== undefined) {
    product.compareAtCents =
      parsed.data.compareAtCents && parsed.data.compareAtCents > product.priceCents
        ? parsed.data.compareAtCents
        : null;
  }
  if (parsed.data.category !== undefined) product.category = parsed.data.category;
  if (parsed.data.isFeatured !== undefined) product.isFeatured = parsed.data.isFeatured;
  if (parsed.data.isTrending !== undefined) product.isTrending = parsed.data.isTrending;
  if (parsed.data.isNew !== undefined) product.isNew = parsed.data.isNew;
  if (parsed.data.isSale !== undefined) product.isSale = parsed.data.isSale;
  addAuditLog(store, 'admin@vastra', 'Product Updated', 'product', product.sku, `Updated ${product.name}`);
  saveStore(store);
  res.json({ product });
});

app.patch('/api/admin/products/:productId/stock', requireAdmin, (req, res) => {
  const parsed = z
    .object({
      variantId: z.string().min(1),
      stock: z.number().int().min(0).max(10000),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid stock value.' });
    return;
  }
  const store = loadStore();
  const product = store.products.find((p) => p.id === req.params.productId);
  const variant = product?.variants.find((v) => v.id === parsed.data.variantId);
  if (!product || !variant) {
    res.status(404).json({ error: 'Product variant not found.' });
    return;
  }
  variant.stock = parsed.data.stock;
  addAuditLog(
    store,
    'admin@vastra',
    'Inventory Updated',
    'variant',
    variant.id,
    `${product.name} (${variant.colorName}/${variant.size}) set to ${variant.stock}`,
  );
  saveStore(store);
  res.json({ product });
});

app.patch('/api/admin/products/:productId/description', requireAdmin, (req, res) => {
  const parsed = z
    .object({
      description: z.string().trim().min(10).max(1200),
      fitNote: z.string().trim().max(220).optional(),
      tags: z.array(z.string().trim().min(1).max(32)).max(10).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid editorial description (10–1200 characters).' });
    return;
  }
  const store = loadStore();
  const product = store.products.find((p) => p.id === req.params.productId);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  product.description = parsed.data.description;
  if (parsed.data.fitNote) {
    product.fitNote = parsed.data.fitNote;
  }
  if (parsed.data.tags && parsed.data.tags.length > 0) {
    product.tags = Array.from(new Set(parsed.data.tags.map((t) => t.toLowerCase())));
  }
  addAuditLog(
    store,
    'admin@vastra',
    'Description Approved & Published',
    'product',
    product.sku,
    `Updated editorial copy for ${product.name}`,
  );
  saveStore(store);
  res.json({ product });
});

function resolveAiOwnerKey(req: Request): string {
  const token = extractBearerToken(req.headers.authorization);
  const session = token ? verifySessionToken(token) : null;
  if (session?.sub) {
    return sanitizeOwnerKey(`u_${session.sub}`);
  }
  const guestHeader = typeof req.headers['x-vastra-guest-id'] === 'string' ? req.headers['x-vastra-guest-id'] : '';
  const bodyGuest = typeof req.body?.guestSessionId === 'string' ? req.body.guestSessionId : '';
  return sanitizeOwnerKey(guestHeader || bodyGuest || req.ip || 'guest');
}

app.post('/api/ai/visual-search', rateLimit(20, 60_000), async (req, res) => {
  const parsed = z
    .object({
      imageBase64: z.string().min(32).max(6_000_000),
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      consentGranted: z.boolean(),
      guestSessionId: z.string().max(96).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please upload a valid JPEG, PNG, or WebP photo (max 4 MB) and grant consent.' });
    return;
  }
  try {
    const store = loadStore();
    const result = await runVisualSearchAi({
      imageBase64: parsed.data.imageBase64,
      mimeType: parsed.data.mimeType,
      consentGranted: parsed.data.consentGranted,
      ownerKey: resolveAiOwnerKey(req),
      products: store.products,
    });
    res.json(result);
  } catch (err) {
    if (err instanceof AiBackendError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Unable to complete visual search right now.' });
  }
});

app.post('/api/ai/wardrobe-tag', rateLimit(20, 60_000), async (req, res) => {
  const parsed = z
    .object({
      imageBase64: z.string().min(32).max(6_000_000),
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      consentGranted: z.boolean(),
      guestSessionId: z.string().max(96).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please upload a valid JPEG, PNG, or WebP photo (max 4 MB) and grant consent.' });
    return;
  }
  try {
    const result = await runWardrobeTagAi({
      imageBase64: parsed.data.imageBase64,
      mimeType: parsed.data.mimeType,
      consentGranted: parsed.data.consentGranted,
      ownerKey: resolveAiOwnerKey(req),
    });
    res.json(result);
  } catch (err) {
    if (err instanceof AiBackendError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Unable to tag wardrobe photo right now.' });
  }
});

app.post('/api/ai/review-summary', rateLimit(30, 60_000), async (req, res) => {
  const parsed = z
    .object({
      productId: z.string().trim().min(1).max(120),
      guestSessionId: z.string().max(96).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  try {
    const store = loadStore();
    const result = await runReviewSummaryAi({
      productId: parsed.data.productId,
      ownerKey: resolveAiOwnerKey(req),
      reviews: store.reviews,
    });
    res.json(result);
  } catch (err) {
    if (err instanceof AiBackendError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Unable to summarize reviews right now.' });
  }
});

app.post('/api/ai/chat', rateLimit(30, 60_000), async (req, res) => {
  const parsed = z
    .object({
      message: z.string().trim().min(1).max(800),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'assistant']),
            text: z.string().max(800),
          }),
        )
        .max(12)
        .optional(),
      guestSessionId: z.string().max(96).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a short question (up to 800 characters).' });
    return;
  }
  try {
    const store = loadStore();
    const result = await runCatalogChatAi({
      message: parsed.data.message,
      history: parsed.data.history ?? [],
      ownerKey: resolveAiOwnerKey(req),
      products: store.products,
      reviews: store.reviews,
    });
    res.json(result);
  } catch (err) {
    if (err instanceof AiBackendError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Unable to answer right now. Please try again shortly.' });
  }
});

app.post('/api/admin/ai-description', requireAdmin, rateLimit(30, 60_000), async (req, res) => {
  const parsed = z
    .object({
      name: z.string().trim().min(3).max(120),
      gender: z.enum(['women', 'men', 'unisex']),
      category: z.string().trim().min(2).max(60),
      collection: z.string().trim().min(2).max(80),
      fabric: z.string().trim().min(3).max(200),
      colorName: z.string().trim().max(40).optional(),
      notes: z.string().trim().max(400).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter name, category, collection, and fabric before drafting copy.' });
    return;
  }
  try {
    const result = await runProductDescriptionAi({
      name: parsed.data.name,
      gender: parsed.data.gender,
      category: parsed.data.category,
      collection: parsed.data.collection,
      fabric: parsed.data.fabric,
      colorName: parsed.data.colorName,
      notes: parsed.data.notes,
      ownerKey: 'admin_vastra',
    });
    res.json(result);
  } catch (err) {
    if (err instanceof AiBackendError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Unable to generate description draft right now.' });
  }
});

app.delete('/api/admin/products/:productId', requireAdmin, (req, res) => {
  const store = loadStore();
  const product = store.products.find((p) => p.id === req.params.productId);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  product.active = false;
  addAuditLog(store, 'admin@vastra', 'Product Archived', 'product', product.sku, `Archived ${product.name}`);
  saveStore(store);
  res.json({ ok: true });
});

app.patch('/api/admin/orders/:orderId', requireAdmin, (req, res) => {
  const parsed = z
    .object({
      orderStatus: z
        .enum([
          'confirmed',
          'preparing',
          'shipped',
          'delivered',
          'cancellation_requested',
          'cancelled',
          'return_requested',
          'returned',
        ])
        .optional(),
      trackingNumber: z.string().trim().max(80).optional(),
      paymentStatus: z
        .enum(['pending', 'authorized_sandbox', 'paid_sandbox', 'cod_due', 'failed', 'refunded'])
        .optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid order update.' });
    return;
  }
  const store = loadStore();
  const order = store.orders.find((o) => o.id === req.params.orderId);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (parsed.data.orderStatus) order.orderStatus = parsed.data.orderStatus;
  if (parsed.data.trackingNumber !== undefined) order.trackingNumber = parsed.data.trackingNumber;
  if (parsed.data.paymentStatus) order.paymentStatus = parsed.data.paymentStatus;
  order.updatedAt = new Date().toISOString();
  addAuditLog(
    store,
    'admin@vastra',
    'Order Updated',
    'order',
    order.orderNumber,
    `Status: ${order.orderStatus}`,
  );
  saveStore(store);
  res.json({ order });
});

app.post('/api/admin/coupons', requireAdmin, (req, res) => {
  const parsed = z
    .object({
      code: z.string().trim().min(3).max(30),
      description: z.string().trim().min(3).max(160),
      discountType: z.enum(['percent', 'fixed']),
      discountValue: z.number().int().min(1).max(100000),
      minOrderCents: z.number().int().min(0).default(0),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coupon details.' });
    return;
  }
  const store = loadStore();
  const code = parsed.data.code.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (store.coupons.some((c) => c.code === code)) {
    res.status(409).json({ error: 'Coupon code already exists.' });
    return;
  }
  const coupon = {
    code,
    description: parsed.data.description,
    discountType: parsed.data.discountType,
    discountValue:
      parsed.data.discountType === 'percent' ? Math.min(80, parsed.data.discountValue) : parsed.data.discountValue,
    minOrderCents: parsed.data.minOrderCents,
    active: true,
    usageCount: 0,
  };
  store.coupons.unshift(coupon);
  addAuditLog(store, 'admin@vastra', 'Coupon Created', 'coupon', coupon.code, coupon.description);
  saveStore(store);
  res.status(201).json({ coupon });
});

app.patch('/api/admin/reviews/:reviewId', requireAdmin, (req, res) => {
  const parsed = z.object({ status: z.enum(['approved', 'rejected']) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid moderation status.' });
    return;
  }
  const store = loadStore();
  const review = store.reviews.find((r) => r.id === req.params.reviewId);
  if (!review) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }
  review.status = parsed.data.status;
  addAuditLog(store, 'admin@vastra', 'Review Moderated', 'review', review.id, `Marked ${review.status}`);
  saveStore(store);
  res.json({ review });
});

app.patch('/api/admin/support/:id', requireAdmin, (req, res) => {
  const parsed = z.object({ status: z.enum(['open', 'in_progress', 'resolved']) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid ticket status.' });
    return;
  }
  const store = loadStore();
  const ticket = store.supportRequests.find((t) => t.id === req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Support request not found.' });
    return;
  }
  ticket.status = parsed.data.status;
  saveStore(store);
  res.json({ ticket });
});

app.patch('/api/admin/returns/:id', requireAdmin, (req, res) => {
  const parsed = z.object({ status: z.enum(['approved', 'refunded', 'declined']) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid return status.' });
    return;
  }
  const store = loadStore();
  const request = store.returns.find((r) => r.id === req.params.id);
  if (!request) {
    res.status(404).json({ error: 'Return request not found.' });
    return;
  }
  request.status = parsed.data.status;
  const order = store.orders.find((o) => o.id === request.orderId);
  if (order) {
    if (parsed.data.status === 'refunded') {
      order.paymentStatus = 'refunded';
      order.orderStatus = request.requestType === 'cancellation' ? 'cancelled' : 'returned';
    } else if (parsed.data.status === 'approved' && request.requestType === 'cancellation') {
      order.orderStatus = 'cancelled';
    }
    order.updatedAt = new Date().toISOString();
  }
  addAuditLog(store, 'admin@vastra', 'Return Updated', 'return', request.orderNumber, `Status: ${request.status}`);
  saveStore(store);
  res.json({ request });
});

app.post('/api/admin/supabase/sync', requireAdmin, async (_req, res) => {
  const store = loadStore();
  const result = await syncCatalogToSupabase(store.products, store.coupons, store.reviews);
  if (!result.synced) {
    res.status(400).json(result);
    return;
  }
  addAuditLog(
    store,
    'admin@vastra',
    'Supabase Sync',
    'database',
    'omefrdthxrywojqpuiom',
    `Synced ${result.products} products, ${result.coupons} coupons, ${result.reviews} reviews.`,
  );
  saveStore(store);
  res.json(result);
});

// ------------------------------------------------------------------
// Live Auction Marketplace Routes
// ------------------------------------------------------------------
registerAuctionRoutes(app, {
  requireUser,
  requireAdmin,
  extractOptionalUser,
  sanitizeImageUrl,
  rateLimit,
});

// ------------------------------------------------------------------
// Fashion Battle & Fashion Swap Zone Routes
// ------------------------------------------------------------------
const communityRouteOptions = {
  requireUser,
  requireAdmin,
  extractOptionalUser,
  sanitizeImageUrl,
  rateLimit,
};
registerFashionBattleRoutes(app, communityRouteOptions);
registerFashionSwapRoutes(app, communityRouteOptions);

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// SEO endpoints
app.get('/robots.txt', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.type('text/plain').send(
    ['User-agent: *', 'Allow: /', 'Disallow: /admin', 'Disallow: /account', 'Disallow: /checkout'].join('\n'),
  );
});

app.get('/sitemap.xml', (_req, res) => {
  const store = loadStore();
  const base = process.env.APP_URL?.trim() || 'http://localhost:3000';
  const urls = [
    '/',
    '/shop',
    '/women',
    '/men',
    '/collections',
    '/about',
    '/contact',
    ...store.products.filter((p) => p.active).map((p) => `/product/${p.slug}`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${base}${u}</loc></url>`).join('\n')}
</urlset>`;
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.type('application/xml').send(xml);
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd && !process.env.VERCEL) {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = await import(/* @vite-ignore */ vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) ||
            filePath.includes(`${path.sep}images${path.sep}`) ||
            filePath.includes(`${path.sep}src${path.sep}assets${path.sep}images${path.sep}`)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VASTRA server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  start().catch((err) => {
    console.error('Failed to start VASTRA server:', err);
    process.exit(1);
  });
}

// Ensure API errors always return clean JSON instead of HTML stack traces
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) return;
  console.error(`Unhandled server error on ${req.method} ${req.path}:`, err);
  if (req.path.startsWith('/api')) {
    res.status(500).json({ error: 'Server error while processing your request. Please try again.' });
    return;
  }
  res.status(500).send('Internal Server Error');
});

export { app };
export default app;
