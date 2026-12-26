import type { CartItem, Coupon, PricingSummary, Product } from '../types';
import { CURRENCIES, type SupportedCurrency } from './i18n.ts';

export const FREE_SHIPPING_THRESHOLD_CENTS = 35000; // $350.00
export const STANDARD_SHIPPING_CENTS = 1800; // $18.00
export const TAX_RATE = 0.08; // 8%

export function convertUsdCents(usdCents: number, currency: SupportedCurrency = 'USD'): number {
  const safe = Number.isFinite(usdCents) ? usdCents : 0;
  const cfg = CURRENCIES[currency] || CURRENCIES.USD;
  return Math.round(safe * cfg.rateFromUsd);
}

export function formatMoney(usdCents: number, currency: string = 'USD'): string {
  const code = (currency in CURRENCIES ? currency : 'USD') as SupportedCurrency;
  const cfg = CURRENCIES[code];
  const converted = convertUsdCents(usdCents, code);
  const wholeOnly = code === 'INR';
  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: 0,
    maximumFractionDigits: wholeOnly ? 0 : 2,
  }).format(converted / 100);
}

export function validateCoupon(
  coupon: Coupon | null | undefined,
  subtotalCents: number,
  now = new Date(),
): { valid: boolean; discountCents: number; error: string | null } {
  if (!coupon) {
    return { valid: false, discountCents: 0, error: 'Coupon code not found.' };
  }
  if (!coupon.active) {
    return { valid: false, discountCents: 0, error: 'This coupon is no longer active.' };
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < now.getTime()) {
    return { valid: false, discountCents: 0, error: 'This coupon has expired.' };
  }
  if (typeof coupon.usageLimit === 'number' && coupon.usageCount >= coupon.usageLimit) {
    return { valid: false, discountCents: 0, error: 'This coupon has reached its usage limit.' };
  }
  if (subtotalCents < coupon.minOrderCents) {
    return {
      valid: false,
      discountCents: 0,
      error: `Minimum order of ${formatMoney(coupon.minOrderCents)} required.`,
    };
  }

  let rawDiscount =
    coupon.discountType === 'percent'
      ? Math.round((subtotalCents * coupon.discountValue) / 100)
      : coupon.discountValue;

  if (typeof coupon.maxDiscountCents === 'number') {
    rawDiscount = Math.min(rawDiscount, coupon.maxDiscountCents);
  }

  const discountCents = Math.max(0, Math.min(rawDiscount, subtotalCents));
  return { valid: true, discountCents, error: null };
}

export function calculateOrderTotals(
  items: CartItem[],
  products: Product[],
  couponCode?: string | null,
  coupons: Coupon[] = [],
  now = new Date(),
): PricingSummary {
  let subtotalCents = 0;
  for (const item of items) {
    const product = products.find((p) => p.id === item.productId && p.active);
    if (!product) continue;
    const qty = Math.max(0, Math.floor(item.quantity));
    subtotalCents += product.priceCents * qty;
  }

  let discountCents = 0;
  let appliedCoupon: Coupon | null = null;
  let couponError: string | null = null;

  const trimmed = couponCode?.trim().toUpperCase();
  if (trimmed) {
    const matched = coupons.find((c) => c.code.toUpperCase() === trimmed);
    const check = validateCoupon(matched, subtotalCents, now);
    if (check.valid && matched) {
      discountCents = check.discountCents;
      appliedCoupon = matched;
    } else {
      couponError = check.error;
    }
  }

  const taxableAmount = Math.max(0, subtotalCents - discountCents);
  const shippingCents =
    subtotalCents === 0 || taxableAmount >= FREE_SHIPPING_THRESHOLD_CENTS
      ? 0
      : STANDARD_SHIPPING_CENTS;
  const taxCents = Math.round(taxableAmount * TAX_RATE);
  const totalCents = taxableAmount + shippingCents + taxCents;
  const remainingForFreeShippingCents = Math.max(0, FREE_SHIPPING_THRESHOLD_CENTS - taxableAmount);

  return {
    subtotalCents,
    discountCents,
    shippingCents,
    taxCents,
    totalCents,
    freeShippingThresholdCents: FREE_SHIPPING_THRESHOLD_CENTS,
    remainingForFreeShippingCents,
    appliedCoupon,
    couponError,
  };
}

export function damerauLevenshtein(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  if (s === t) return 0;
  if (s.length === 0) return t.length;
  if (t.length === 0) return s.length;

  const dp: number[][] = Array.from({ length: s.length + 1 }, () =>
    new Array<number>(t.length + 1).fill(0),
  );
  for (let i = 0; i <= s.length; i++) dp[i][0] = i;
  for (let j = 0; j <= t.length; j++) dp[0][j] = j;

  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[s.length][t.length];
}

export function fuzzySearchScore(product: Product, rawQuery: string): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 1;

  const haystack = [
    product.name,
    product.category,
    product.collection,
    product.gender,
    product.fabric,
    product.description,
    ...product.tags,
    ...product.variants.map((v) => v.colorName),
  ]
    .join(' ')
    .toLowerCase();

  if (product.name.toLowerCase().includes(query)) return 100;
  if (haystack.includes(query)) return 70;

  const queryTerms = query.split(/\s+/).filter(Boolean);
  const words = haystack.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  let score = 0;

  for (const term of queryTerms) {
    if (haystack.includes(term)) {
      score += 30;
      continue;
    }
    const maxDist = term.length >= 6 ? 2 : term.length >= 4 ? 1 : 0;
    if (maxDist === 0) continue;
    let bestDist = Infinity;
    for (const word of words) {
      if (Math.abs(word.length - term.length) > maxDist) continue;
      const dist = damerauLevenshtein(term, word);
      if (dist < bestDist) bestDist = dist;
      if (bestDist === 1) break;
    }
    if (bestDist <= maxDist) {
      score += bestDist === 1 ? 18 : 10;
    }
  }
  return score;
}

export interface ProductFilterOptions {
  query?: string;
  gender?: string;
  category?: string;
  collection?: string;
  size?: string;
  color?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
  inStockOnly?: boolean;
  isNew?: boolean;
  isTrending?: boolean;
  isSale?: boolean;
  sort?: 'featured' | 'newest' | 'price-asc' | 'price-desc';
}

export function filterAndSortProducts(products: Product[], filters: ProductFilterOptions): Product[] {
  const scored = products
    .filter((product) => {
      if (!product.active) return false;
      if (filters.gender && filters.gender !== 'all' && product.gender !== filters.gender) return false;
      if (filters.category && filters.category !== 'all' && product.category.toLowerCase() !== filters.category.toLowerCase()) {
        return false;
      }
      if (filters.collection && filters.collection !== 'all' && product.collection.toLowerCase() !== filters.collection.toLowerCase()) {
        return false;
      }
      if (filters.isNew && !product.isNew) return false;
      if (filters.isTrending && !product.isTrending) return false;
      if (filters.isSale && !product.isSale) return false;
      if (typeof filters.minPriceCents === 'number' && product.priceCents < filters.minPriceCents) return false;
      if (typeof filters.maxPriceCents === 'number' && product.priceCents > filters.maxPriceCents) return false;
      if (filters.size && filters.size !== 'all') {
        if (!product.variants.some((v) => v.size === filters.size && (!filters.inStockOnly || v.stock > 0))) {
          return false;
        }
      }
      if (filters.color && filters.color !== 'all') {
        if (!product.variants.some((v) => v.colorName.toLowerCase() === filters.color!.toLowerCase())) {
          return false;
        }
      }
      if (filters.inStockOnly && !product.variants.some((v) => v.stock > 0)) {
        return false;
      }
      return true;
    })
    .map((product) => ({
      product,
      score: filters.query ? fuzzySearchScore(product, filters.query) : 1,
    }))
    .filter((entry) => entry.score > 0);

  scored.sort((a, b) => {
    if (filters.query && b.score !== a.score) return b.score - a.score;
    switch (filters.sort) {
      case 'price-asc':
        return a.product.priceCents - b.product.priceCents;
      case 'price-desc':
        return b.product.priceCents - a.product.priceCents;
      case 'newest':
        return new Date(b.product.createdAt).getTime() - new Date(a.product.createdAt).getTime();
      case 'featured':
      default:
        return Number(Boolean(b.product.isFeatured)) - Number(Boolean(a.product.isFeatured));
    }
  });

  return scored.map((entry) => entry.product);
}

export function getRelatedProducts(target: Product, allProducts: Product[], limit = 3): Product[] {
  return allProducts
    .filter((p) => p.active && p.id !== target.id)
    .map((p) => {
      let score = 0;
      if (p.gender === target.gender) score += 3;
      if (p.collection === target.collection) score += 3;
      if (p.category === target.category) score += 2;
      const sharedTags = p.tags.filter((t) => target.tags.includes(t)).length;
      score += sharedTags;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.p);
}

export function getTotalStock(product: Product): number {
  return product.variants.reduce((sum, v) => sum + v.stock, 0);
}

export function getLowStockVariants(products: Product[]) {
  const alerts: Array<{ productId: string; productName: string; sku: string; variantId: string; label: string; stock: number }> = [];
  for (const product of products) {
    for (const v of product.variants) {
      if (v.stock <= v.lowStockThreshold) {
        alerts.push({
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          variantId: v.id,
          label: `${v.colorName} / ${v.size}`,
          stock: v.stock,
        });
      }
    }
  }
  return alerts.sort((a, b) => a.stock - b.stock);
}
