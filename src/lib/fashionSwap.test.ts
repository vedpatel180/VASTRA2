import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSwapOwnerSummary,
  computeSwapTransactionStage,
  filterSwapListings,
  validateSwapRequestInput,
} from './fashionSwap.ts';
import type { SwapListing, SwapTransaction } from '../types.ts';

function makeListing(id: string, ownerId: string, overrides: Partial<SwapListing> = {}): SwapListing {
  return {
    id,
    ownerId,
    ownerName: `Owner ${ownerId}`,
    title: `Piece ${id}`,
    description: 'Clean luxury garment ready for exchange.',
    images: ['/images/product_linen_blazer_1798097183077.jpg'],
    brand: 'VASTRA',
    category: 'Luxury Clothing',
    size: 'M',
    condition: 'Like New',
    estimatedValueCents: 42000,
    preferredCategories: ['Streetwear'],
    preferredSizes: ['M', 'L'],
    cashPreference: 'even_swap',
    featured: false,
    trending: false,
    status: 'available',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

test('filterSwapListings hides unapproved items and filters by category, size, condition, and value', () => {
  const a = makeListing('s1', 'u1', { category: 'Sneakers', size: 'EU 42', estimatedValueCents: 25000 });
  const b = makeListing('s2', 'u2', { category: 'Luxury Clothing', status: 'pending_approval' });
  const c = makeListing('s3', 'u3', { category: 'Luxury Clothing', condition: 'New', estimatedValueCents: 60000 });
  assert.equal(filterSwapListings([a, b, c]).length, 2);
  assert.equal(filterSwapListings([a, b, c], { category: 'Sneakers' }).length, 1);
  assert.equal(filterSwapListings([a, b, c], { minValueCents: 40000 }).length, 1);
  assert.equal(filterSwapListings([a, b, c], { condition: 'New' }).length, 1);
});

test('validateSwapRequestInput blocks self-swap, unavailable listings, duplicates, and suspension', () => {
  const target = makeListing('target', 'user-b');
  const offered = makeListing('offered', 'user-a');
  assert.equal(validateSwapRequestInput({ requesterId: null, targetListing: target, offeredListing: offered, hasDuplicateActive: false }).ok, false);
  assert.equal(validateSwapRequestInput({ requesterId: 'user-b', targetListing: target, offeredListing: makeListing('own', 'user-b'), hasDuplicateActive: false }).ok, false);
  assert.equal(validateSwapRequestInput({ requesterId: 'user-a', targetListing: { ...target, status: 'reserved' }, offeredListing: offered, hasDuplicateActive: false }).ok, false);
  assert.equal(validateSwapRequestInput({ requesterId: 'user-a', targetListing: target, offeredListing: offered, hasDuplicateActive: true }).ok, false);
  assert.equal(validateSwapRequestInput({ requesterId: 'user-a', isSuspended: true, targetListing: target, offeredListing: offered, hasDuplicateActive: false }).ok, false);
  assert.equal(validateSwapRequestInput({ requesterId: 'user-a', targetListing: target, offeredListing: offered, hasDuplicateActive: false }).ok, true);
});

test('computeSwapTransactionStage enforces dual-party confirmation before completion', () => {
  const base = {
    stage: 'request_accepted' as const,
    shippingA: null,
    shippingB: null,
    dispatchedA: false,
    dispatchedB: false,
    deliveredA: false,
    deliveredB: false,
    confirmedReceiptA: false,
    confirmedReceiptB: false,
  };
  assert.equal(computeSwapTransactionStage(base), 'request_accepted');
  assert.equal(
    computeSwapTransactionStage({
      ...base,
      shippingA: { carrier: 'DHL', trackingNumber: '123', submittedAt: '' },
      shippingB: { carrier: 'UPS', trackingNumber: '456', submittedAt: '' },
    }),
    'shipping_submitted',
  );
  assert.equal(
    computeSwapTransactionStage({
      ...base,
      dispatchedA: true,
      dispatchedB: true,
      deliveredA: true,
      deliveredB: true,
      confirmedReceiptA: true,
      confirmedReceiptB: false,
    }),
    'delivery_confirmed',
  );
  assert.equal(
    computeSwapTransactionStage({
      ...base,
      dispatchedA: true,
      dispatchedB: true,
      deliveredA: true,
      deliveredB: true,
      confirmedReceiptA: true,
      confirmedReceiptB: true,
    }),
    'completed',
  );
  assert.equal(computeSwapTransactionStage({ ...base, stage: 'disputed' }), 'disputed');
});

test('computeSwapOwnerSummary calculates ratings and reliability accurately', () => {
  const tx: SwapTransaction = {
    id: 'tx-1',
    requestId: 'req-1',
    userAId: 'u1',
    userAName: 'Aria',
    userBId: 'u2',
    userBName: 'Devon',
    listingAId: 'l1',
    listingATitle: 'Coat',
    listingAImage: '',
    listingBId: 'l2',
    listingBTitle: 'Jacket',
    listingBImage: '',
    agreedCashDiffCents: 0,
    agreedTerms: 'Even swap',
    stage: 'completed',
    dispatchedA: true,
    dispatchedB: true,
    deliveredA: true,
    deliveredB: true,
    confirmedReceiptA: true,
    confirmedReceiptB: true,
    createdAt: '',
    updatedAt: '',
  };
  const summary = computeSwapOwnerSummary(
    'u2',
    'Devon Cole',
    [
      { id: 'r1', transactionId: 'tx-1', reviewerId: 'u1', reviewerName: 'Aria', revieweeId: 'u2', rating: 5, comment: 'Impeccable', verifiedSwap: true, createdAt: '' },
    ],
    [tx],
  );
  assert.equal(summary.averageRating, 5);
  assert.equal(summary.completedSwaps, 1);
  assert.equal(summary.reliabilityPercent, 100);
  assert.equal(summary.verified, true);
});
