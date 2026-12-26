import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOrderTotals,
  convertUsdCents,
  damerauLevenshtein,
  filterAndSortProducts,
  formatMoney,
  fuzzySearchScore,
  getLowStockVariants,
  validateCoupon,
} from './commerce';
import type { Coupon, Product } from '../types';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    slug: 'cashmere-coat',
    sku: 'VTR-001',
    name: 'Aurelia Double-Breasted Cashmere Coat',
    gender: 'women',
    category: 'Outerwear',
    collection: 'Atelier Winter',
    priceCents: 89000,
    description: 'Italian wool-cashmere coat.',
    fabric: '80% Virgin Wool, 20% Cashmere',
    care: 'Dry clean only',
    origin: 'Made in Italy',
    fitNote: 'Tailored fit',
    images: ['/img1.jpg'],
    tags: ['cashmere', 'winter', 'coat'],
    isFeatured: true,
    isNew: true,
    active: true,
    createdAt: '2026-10-01T00:00:00Z',
    variants: [
      { id: 'v1', colorName: 'Charcoal', colorHex: '#2C2C2A', size: 'S', stock: 2, lowStockThreshold: 4 },
      { id: 'v2', colorName: 'Charcoal', colorHex: '#2C2C2A', size: 'M', stock: 10, lowStockThreshold: 4 },
    ],
  },
  {
    id: 'p2',
    slug: 'silk-shirt',
    sku: 'VTR-002',
    name: 'Sora Mulberry Silk Shirt',
    gender: 'women',
    category: 'Shirts',
    collection: 'Monolith Essentials',
    priceCents: 20000,
    description: 'Relaxed ivory mulberry silk shirt.',
    fabric: '100% Mulberry Silk',
    care: 'Hand wash cold',
    origin: 'Made in Italy',
    fitNote: 'Relaxed fit',
    images: ['/img2.jpg'],
    tags: ['silk', 'ivory'],
    isSale: true,
    active: true,
    createdAt: '2026-10-05T00:00:00Z',
    variants: [
      { id: 'v3', colorName: 'Ivory', colorHex: '#F3EFE6', size: 'M', stock: 8, lowStockThreshold: 3 },
    ],
  },
];

const coupons: Coupon[] = [
  {
    code: 'VASTRA10',
    description: '10% off orders over $250',
    discountType: 'percent',
    discountValue: 10,
    minOrderCents: 25000,
    active: true,
    usageCount: 0,
  },
  {
    code: 'EXPIRED50',
    description: 'Expired coupon',
    discountType: 'fixed',
    discountValue: 5000,
    minOrderCents: 0,
    active: true,
    usageCount: 0,
    expiresAt: '2020-01-01T00:00:00Z',
  },
];

test('damerauLevenshtein handles transpositions and edits', () => {
  assert.equal(damerauLevenshtein('cashmere', 'cashmre'), 1);
  assert.equal(damerauLevenshtein('silk', 'slik'), 1);
  assert.equal(damerauLevenshtein('linen', 'linen'), 0);
});

test('fuzzySearchScore matches typo queries accurately', () => {
  assert.ok(fuzzySearchScore(sampleProducts[0], 'cashmre') > 0);
  assert.ok(fuzzySearchScore(sampleProducts[1], 'slik') > 0);
  assert.equal(fuzzySearchScore(sampleProducts[1], 'cashmere'), 0);
});

test('calculateOrderTotals applies coupon, free shipping threshold, and tax', () => {
  const highOrder = calculateOrderTotals(
    [{ productId: 'p1', variantId: 'v2', quantity: 1 }],
    sampleProducts,
    'VASTRA10',
    coupons,
    new Date('2026-12-01T00:00:00Z'),
  );
  assert.equal(highOrder.subtotalCents, 89000);
  assert.equal(highOrder.discountCents, 8900);
  assert.equal(highOrder.shippingCents, 0);
  assert.equal(highOrder.taxCents, Math.round((89000 - 8900) * 0.08));
  assert.equal(highOrder.totalCents, 89000 - 8900 + highOrder.taxCents);

  const lowOrder = calculateOrderTotals(
    [{ productId: 'p2', variantId: 'v3', quantity: 1 }],
    sampleProducts,
    'VASTRA10',
    coupons,
    new Date('2026-12-01T00:00:00Z'),
  );
  assert.equal(lowOrder.discountCents, 0);
  assert.equal(lowOrder.shippingCents, 1800);
  assert.ok(lowOrder.couponError?.includes('Minimum order'));
});

test('validateCoupon rejects expired coupons', () => {
  const result = validateCoupon(coupons[1], 50000, new Date('2026-12-01T00:00:00Z'));
  assert.equal(result.valid, false);
  assert.equal(result.discountCents, 0);
});

test('low-minimum coupons apply cleanly on single-item orders ($34+)', () => {
  const hatProduct: Product = {
    ...sampleProducts[1],
    id: 'p-hat',
    name: 'Classic Hat',
    priceCents: 3400,
    variants: [{ id: 'v-hat', colorName: 'Black', colorHex: '#111111', size: 'OS', stock: 5, lowStockThreshold: 2 }],
  };
  const lowThresholdCoupons: Coupon[] = [
    { code: 'VASTRA10', description: '10% off orders over $20', discountType: 'percent', discountValue: 10, minOrderCents: 2000, active: true, usageCount: 0 },
    { code: 'WELCOME15', description: '15% off any order', discountType: 'percent', discountValue: 15, minOrderCents: 0, maxDiscountCents: 3000, active: true, usageCount: 0 },
  ];
  const withVastra10 = calculateOrderTotals(
    [{ productId: 'p-hat', variantId: 'v-hat', quantity: 1 }],
    [hatProduct],
    'VASTRA10',
    lowThresholdCoupons,
  );
  assert.equal(withVastra10.couponError, null);
  assert.equal(withVastra10.appliedCoupon?.code, 'VASTRA10');
  assert.equal(withVastra10.discountCents, 340);

  const withWelcome15 = calculateOrderTotals(
    [{ productId: 'p-hat', variantId: 'v-hat', quantity: 1 }],
    [hatProduct],
    'WELCOME15',
    lowThresholdCoupons,
  );
  assert.equal(withWelcome15.couponError, null);
  assert.equal(withWelcome15.discountCents, 510);
});

test('filterAndSortProducts filters by sale and sorts by price ascending', () => {
  const sale = filterAndSortProducts(sampleProducts, { isSale: true });
  assert.equal(sale.length, 1);
  assert.equal(sale[0].id, 'p2');

  const sorted = filterAndSortProducts(sampleProducts, { sort: 'price-asc' });
  assert.equal(sorted[0].id, 'p2');
  assert.equal(sorted[1].id, 'p1');
});

test('getLowStockVariants flags variants at or below threshold', () => {
  const alerts = getLowStockVariants(sampleProducts);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].variantId, 'v1');
});

test('convertUsdCents converts accurately across supported currencies', () => {
  assert.equal(convertUsdCents(10000, 'USD'), 10000);
  assert.equal(convertUsdCents(10000, 'INR'), 845000);
  assert.equal(convertUsdCents(10000, 'AUD'), 15400);
  assert.equal(convertUsdCents(10000, 'CAD'), 13900);
  assert.equal(convertUsdCents(10000, 'AED'), 36700);
});

test('formatMoney formats USD, INR, AUD, CAD, and AED properly', () => {
  assert.ok(formatMoney(10000, 'USD').includes('100'));
  assert.ok(formatMoney(10000, 'INR').includes('₹') || formatMoney(10000, 'INR').includes('INR'));
  assert.ok(formatMoney(10000, 'AUD').includes('154'));
  assert.ok(formatMoney(10000, 'CAD').includes('139'));
  assert.ok(formatMoney(10000, 'AED').includes('367'));
});

