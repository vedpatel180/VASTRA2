import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterAndSortAuctions,
  formatAuctionCountdown,
  getEffectiveAuctionStatus,
  getMinimumNextBidCents,
  getUserBidStatus,
  maskBidderName,
  validateBidAmount,
} from './auctions.ts';
import type { AuctionListing } from '../types.ts';

const NOW = Date.parse('2026-12-29T12:00:00Z');

function makeAuction(overrides: Partial<AuctionListing> = {}): AuctionListing {
  return {
    id: 'auc-test-1',
    slug: 'test-cashmere-coat',
    sellerId: 'seller-1',
    sellerName: 'VASTRA Archive',
    title: 'Cashmere Overcoat',
    brand: 'VASTRA',
    category: 'Outerwear',
    size: 'M',
    condition: 'New',
    description: 'Sculpted Italian wool-cashmere coat.',
    images: ['/images/product_cashmere_overcoat_1798097181092.jpg'],
    retailPriceCents: 65000,
    startingBidCents: 20000,
    currentBidCents: 20000,
    minIncrementCents: 2500,
    reservePriceCents: null,
    hasReserve: false,
    reserveMet: true,
    startTime: new Date(NOW - 3600_000).toISOString(),
    endTime: new Date(NOW + 3600_000 * 5).toISOString(),
    durationHours: 24,
    status: 'live',
    bidCount: 0,
    bidderCount: 0,
    highestBidderId: null,
    highestBidderLabel: null,
    paymentStatus: 'unpaid',
    createdAt: new Date(NOW - 7200_000).toISOString(),
    updatedAt: new Date(NOW - 3600_000).toISOString(),
    ...overrides,
  };
}

test('maskBidderName hides personal identity while staying readable', () => {
  assert.equal(maskBidderName('Vedant Sharma'), 'V****t S.');
  assert.equal(maskBidderName('Asha'), 'A**a');
  assert.equal(maskBidderName('', 'usr-98abc'), 'Collector ABC');
});

test('getMinimumNextBidCents enforces starting bid first then current + increment', () => {
  assert.equal(getMinimumNextBidCents(makeAuction({ bidCount: 0, currentBidCents: 20000, minIncrementCents: 2500 })), 20000);
  assert.equal(getMinimumNextBidCents(makeAuction({ bidCount: 2, currentBidCents: 25000, minIncrementCents: 2500 })), 27500);
});

test('validateBidAmount enforces auth, suspension, self-bid block, live window, and minimum increment', () => {
  const live = makeAuction({ bidCount: 1, currentBidCents: 22500, minIncrementCents: 2500, highestBidderId: 'buyer-1' });

  assert.equal(validateBidAmount(live, null, 25000, NOW).ok, false);
  assert.equal(validateBidAmount(live, 'buyer-2', 25000, NOW, { isSuspended: true }).ok, false);
  assert.equal(validateBidAmount(live, 'seller-1', 30000, NOW).ok, false);
  assert.equal(validateBidAmount(live, 'buyer-2', 24999, NOW).ok, false);
  assert.equal(validateBidAmount(live, 'buyer-2', 25000, NOW).ok, true);

  const ended = makeAuction({ endTime: new Date(NOW - 1000).toISOString() });
  assert.equal(validateBidAmount(ended, 'buyer-2', 50000, NOW).ok, false);
  const upcoming = makeAuction({ startTime: new Date(NOW + 60_000).toISOString(), status: 'scheduled' });
  assert.equal(validateBidAmount(upcoming, 'buyer-2', 50000, NOW).ok, false);
});

test('getEffectiveAuctionStatus settles reserve met vs unsold vs ended correctly', () => {
  const past = new Date(NOW - 1000).toISOString();
  assert.equal(getEffectiveAuctionStatus(makeAuction({ endTime: past, bidCount: 0 }), NOW), 'ended');
  assert.equal(
    getEffectiveAuctionStatus(makeAuction({ endTime: past, bidCount: 2, currentBidCents: 30000, reservePriceCents: 40000 }), NOW),
    'unsold',
  );
  assert.equal(
    getEffectiveAuctionStatus(makeAuction({ endTime: past, bidCount: 2, currentBidCents: 40000, reservePriceCents: 40000 }), NOW),
    'sold',
  );
});

test('formatAuctionCountdown handles live, ending soon, and ended states', () => {
  const soon = formatAuctionCountdown(new Date(NOW + 90_000).toISOString(), NOW);
  assert.equal(soon.ended, false);
  assert.equal(soon.isEndingSoon, true);
  assert.equal(soon.minutes, 1);
  assert.equal(soon.seconds, 30);

  const multiDay = formatAuctionCountdown(new Date(NOW + 2 * 86400_000 + 3600_000).toISOString(), NOW);
  assert.equal(multiDay.days, 2);
  assert.equal(multiDay.hours, 1);
  assert.equal(multiDay.isEndingSoon, false);

  const ended = formatAuctionCountdown(new Date(NOW - 5000).toISOString(), NOW);
  assert.equal(ended.ended, true);
  assert.equal(ended.label, 'Auction Ended');
});

test('filterAndSortAuctions hides unapproved lots and filters by category, price, and status', () => {
  const items = [
    makeAuction({ id: 'a1', category: 'Outerwear', currentBidCents: 30000, bidCount: 2, status: 'live' }),
    makeAuction({ id: 'a2', category: 'Accessories', currentBidCents: 15000, bidCount: 1, status: 'live' }),
    makeAuction({ id: 'a3', category: 'Outerwear', status: 'pending_approval' }),
    makeAuction({ id: 'a4', category: 'Outerwear', status: 'scheduled', startTime: new Date(NOW + 3600_000).toISOString() }),
  ];

  const allPublic = filterAndSortAuctions(items, {}, NOW);
  assert.deepEqual(allPublic.map((i) => i.id), ['a1', 'a2', 'a4']);

  const liveOuterwear = filterAndSortAuctions(items, { category: 'Outerwear', status: 'live', minPriceCents: 25000 }, NOW);
  assert.deepEqual(liveOuterwear.map((i) => i.id), ['a1']);
});

test('getUserBidStatus distinguishes winning, outbid, won, and lost', () => {
  const live = makeAuction({ bidCount: 2, currentBidCents: 25000, highestBidderId: 'u1' });
  assert.equal(getUserBidStatus(live, 'u1', true, NOW), 'winning');
  assert.equal(getUserBidStatus(live, 'u2', true, NOW), 'outbid');
  assert.equal(getUserBidStatus(live, 'u2', false, NOW), null);

  const sold = makeAuction({ endTime: new Date(NOW - 1000).toISOString(), bidCount: 2, currentBidCents: 25000, highestBidderId: 'u1', winnerId: 'u1', status: 'sold' });
  assert.equal(getUserBidStatus(sold, 'u1', true, NOW), 'won');
  assert.equal(getUserBidStatus(sold, 'u2', true, NOW), 'lost');
});
