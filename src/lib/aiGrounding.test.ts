import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFriendlyAiError,
  groundShoppingRecommendations,
  groundVisualSearchMatches,
  normalizeColorHex,
  normalizeWardrobeCorrection,
  pickBestInStockVariant,
  resolveEdgeFunctionUrl,
  sanitizeReviewSummary,
  validateAiPhotoInput,
} from './aiGrounding';
import type { Product } from '../types';

const sampleCatalog: Product[] = [
  {
    id: 'coat-1',
    slug: 'olive-trench',
    sku: 'VTR-101',
    name: 'Verona Belted Gabardine Trench',
    gender: 'women',
    category: 'Outerwear',
    collection: 'Architectural Form',
    priceCents: 9800,
    description: 'Water-repellent organic gabardine trench.',
    fabric: '100% Organic Cotton Gabardine',
    care: 'Dry clean only',
    origin: 'Made in Porto',
    fitNote: 'Relaxed fit',
    images: ['/images/trench.jpg'],
    tags: ['trench', 'olive', 'outerwear'],
    active: true,
    createdAt: '2026-10-01T00:00:00Z',
    variants: [
      { id: 'v-xs-out', colorName: 'Muted Olive', colorHex: '#555A44', size: 'XS', stock: 0, lowStockThreshold: 2 },
      { id: 'v-m-in', colorName: 'Muted Olive', colorHex: '#555A44', size: 'M', stock: 5, lowStockThreshold: 2 },
    ],
  },
  {
    id: 'silk-2',
    slug: 'ivory-silk-shirt',
    sku: 'VTR-102',
    name: 'Sora Mulberry Silk Shirt',
    gender: 'women',
    category: 'Shirts',
    collection: 'Monolith Essentials',
    priceCents: 14500,
    description: 'Fluid ivory mulberry silk shirt.',
    fabric: '100% Mulberry Silk',
    care: 'Hand wash cold',
    origin: 'Made in Como',
    fitNote: 'Tailored drape',
    images: ['/images/silk.jpg'],
    tags: ['silk', 'ivory'],
    active: true,
    createdAt: '2026-10-02T00:00:00Z',
    variants: [
      { id: 'v-s-ivory', colorName: 'Ivory', colorHex: '#F3EFE6', size: 'S', stock: 4, lowStockThreshold: 2 },
    ],
  },
  {
    id: 'soldout-3',
    slug: 'soldout-piece',
    sku: 'VTR-103',
    name: 'Archived Wool Cape',
    gender: 'women',
    category: 'Outerwear',
    collection: 'Archive',
    priceCents: 9000,
    description: 'Out of stock cape.',
    fabric: '100% Wool',
    care: 'Dry clean',
    origin: 'Italy',
    fitNote: 'Oversized',
    images: ['/images/cape.jpg'],
    tags: ['wool'],
    active: true,
    createdAt: '2026-10-02T00:00:00Z',
    variants: [
      { id: 'v-cape-0', colorName: 'Black', colorHex: '#111111', size: 'M', stock: 0, lowStockThreshold: 2 },
    ],
  },
];

test('groundShoppingRecommendations drops invented IDs, over-budget products, and out-of-stock sizes', () => {
  const results = groundShoppingRecommendations(
    [
      { productId: 'fake-id', variantId: 'fake-var', reason: 'Invented item' },
      { productId: 'silk-2', variantId: 'v-s-ivory', reason: 'Over $110 budget' },
      { productId: 'coat-1', variantId: 'v-xs-out', reason: 'Suggested XS which is sold out' },
    ],
    sampleCatalog,
    { maxBudgetUsd: 110, size: 'XS', color: 'Olive' },
  );
  assert.equal(results.length, 0);
});

test('groundShoppingRecommendations picks matching in-stock variant and authoritative DB price', () => {
  const results = groundShoppingRecommendations(
    [{ productId: 'coat-1', variantId: 'v-xs-out', reason: 'Perfect for gallery evening' }],
    sampleCatalog,
    { maxBudgetUsd: 120, size: 'M', color: 'Olive' },
  );
  assert.equal(results.length, 1);
  assert.equal(results[0].variantId, 'v-m-in');
  assert.equal(results[0].priceCents, 9800);
  assert.equal(results[0].stock, 5);
});

test('groundVisualSearchMatches drops invented and sold-out items and clamps scores', () => {
  const matches = groundVisualSearchMatches(
    [
      { productId: 'invented-99', similarityNote: 'Fake', matchScore: 99 },
      { productId: 'soldout-3', similarityNote: 'Sold out', matchScore: 88 },
      { productId: 'coat-1', similarityNote: 'Olive belted trench silhouette', matchScore: 145 },
    ],
    sampleCatalog,
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].productId, 'coat-1');
  assert.equal(matches[0].variantId, 'v-m-in');
  assert.equal(matches[0].priceCents, 9800);
  assert.equal(matches[0].matchScore, 100);
});

test('validateAiPhotoInput enforces allowed MIME types and 4MB ceiling', () => {
  assert.equal(validateAiPhotoInput({ type: 'image/jpeg', size: 1024 }).ok, true);
  assert.equal(validateAiPhotoInput({ type: 'image/svg+xml', size: 512 }).ok, false);
  assert.equal(validateAiPhotoInput({ type: 'image/png', size: 5 * 1024 * 1024 }).ok, false);
});

test('normalizeWardrobeCorrection validates required fields and normalizes color hex', () => {
  assert.equal(normalizeWardrobeCorrection({ clothingType: 'A', colorName: 'Black' }).ok, false);
  const valid = normalizeWardrobeCorrection({
    clothingType: '  Trench Coat ',
    colorName: ' Muted Olive ',
    colorHex: 'invalid',
    season: 'Autumn',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.clothingType, 'Trench Coat');
    assert.equal(valid.value.colorName, 'Muted Olive');
    assert.equal(valid.value.colorHex, '#2C2B29');
  }
  assert.equal(normalizeColorHex('#c7a683'), '#C7A683');
});

test('sanitizeReviewSummary never emits fabricated bullets when reviewCount is 0', () => {
  const empty = sanitizeReviewSummary(
    { overview: 'Invented praise', fitPoints: ['Fits true to size'], fabricPoints: ['Soft'], qualityPoints: ['Great'] },
    0,
    null,
  );
  assert.equal(empty.hasReviews, false);
  assert.equal(empty.fitPoints.length, 0);
  assert.equal(empty.fabricPoints.length, 0);
  assert.equal(empty.qualityPoints.length, 0);
  assert.equal(empty.averageRating, null);
});

test('pickBestInStockVariant never selects 0-stock variants', () => {
  const chosen = pickBestInStockVariant(sampleCatalog[0].variants, 'v-xs-out', 'XS', 'Muted Olive');
  assert.equal(chosen?.id, 'v-m-in');
});

test('resolveEdgeFunctionUrl constructs clean Supabase Edge Function URLs', () => {
  assert.equal(
    resolveEdgeFunctionUrl('https://omefrdthxrywojqpuiom.supabase.co/', '/ai-visual-search'),
    'https://omefrdthxrywojqpuiom.supabase.co/functions/v1/ai-visual-search',
  );
  assert.equal(
    resolveEdgeFunctionUrl('https://omefrdthxrywojqpuiom.supabase.co/rest/v1', 'ai-review-summary'),
    'https://omefrdthxrywojqpuiom.supabase.co/functions/v1/ai-review-summary',
  );
});

test('formatFriendlyAiError maps HTTP statuses to calm user-facing messages', () => {
  assert.ok(formatFriendlyAiError(404).includes('not deployed'));
  assert.ok(formatFriendlyAiError(429).includes('limit'));
});
