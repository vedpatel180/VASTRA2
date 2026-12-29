import assert from 'node:assert/strict';
import test from 'node:test';
import { placeBidAtomic, settleExpiredAuctions, toPublicAuction } from './auctions.ts';
import type { StoreData } from './store.ts';
import { createSeedAuctions } from './auction-seed.ts';

function makeTestStore(): StoreData {
  const { auctions, bids } = createSeedAuctions();
  return {
    products: [],
    coupons: [],
    users: [],
    orders: [],
    reviews: [],
    returns: [],
    supportRequests: [],
    backInStock: [],
    newsletter: [],
    auditLogs: [],
    adminCredentialHash: null,
    orderCounter: 1000,
    auctions,
    auctionBids: bids,
    auctionNotifications: [],
    auctionReports: [],
    battles: [],
    battleEntries: [],
    battleVotes: [],
    battleResults: [],
    userRewards: [],
    swapListings: [],
    swapRequests: [],
    swapMessages: [],
    swapTransactions: [],
    swapReviews: [],
    communityNotifications: [],
    communityReports: [],
  };
}

test('toPublicAuction strips reservePriceCents and bidder identity fields', () => {
  const store = makeTestStore();
  const target = store.auctions.find((a) => a.id === 'auc-03')!;
  const pub = toPublicAuction(target, store, 'some-viewer');
  assert.equal('reservePriceCents' in pub, false);
  assert.equal('highestBidderId' in pub, false);
  assert.equal(pub.hasReserve, true);
  assert.equal(pub.reserveMet, false);
});

test('placeBidAtomic serializes simultaneous bids safely so only valid higher bids win', async () => {
  const store = makeTestStore();
  const auction = store.auctions.find((a) => a.id === 'auc-04')!; // starting $240, 0 bids, min inc $15
  assert.equal(auction.bidCount, 0);

  const [r1, r2] = await Promise.all([
    placeBidAtomic(store, {
      auctionId: auction.id,
      bidderId: 'u-alpha',
      bidderName: 'Alpha Collector',
      amountCents: 25000,
    }),
    placeBidAtomic(store, {
      auctionId: auction.id,
      bidderId: 'u-beta',
      bidderName: 'Beta Collector',
      amountCents: 25000,
    }),
  ]);

  // First succeeds at $250; second MUST fail because min next bid became $265
  assert.equal([r1.ok, r2.ok].filter(Boolean).length, 1);
  assert.equal([r1.ok, r2.ok].filter((ok) => !ok).length, 1);
  assert.equal(auction.currentBidCents, 25000);
  assert.equal(auction.bidCount, 1);

  // Higher bid outbids first bidder and triggers outbid notification
  const winnerId = r1.ok ? 'u-alpha' : 'u-beta';
  const challengerId = r1.ok ? 'u-beta' : 'u-alpha';
  const r3 = await placeBidAtomic(store, {
    auctionId: auction.id,
    bidderId: challengerId,
    bidderName: 'Challenger Buyer',
    amountCents: 27000,
  });
  assert.equal(r3.ok, true);
  assert.equal(auction.highestBidderId, challengerId);
  assert.equal(
    store.auctionNotifications.some((n) => n.userId === winnerId && n.type === 'outbid'),
    true,
  );
});

test('settleExpiredAuctions declares winner and creates 48h payment deadline + notifications', async () => {
  const store = makeTestStore();
  const auction = store.auctions.find((a) => a.id === 'auc-01')!;
  const endMs = Date.parse(auction.endTime);

  const bidRes = await placeBidAtomic(store, {
    auctionId: auction.id,
    bidderId: 'real-winner',
    bidderName: 'Meera Nair',
    amountCents: auction.currentBidCents + auction.minIncrementCents,
    nowMs: endMs - 60_000,
  });
  assert.equal(bidRes.ok, true);

  const changed = settleExpiredAuctions(store, endMs + 1000);
  assert.equal(changed, true);
  assert.equal(auction.status, 'sold');
  assert.equal(auction.winnerId, 'real-winner');
  assert.equal(auction.paymentStatus, 'unpaid');
  assert.ok(auction.paymentDeadline);
  assert.equal(
    store.auctionNotifications.some((n) => n.userId === 'real-winner' && n.type === 'auction_won'),
    true,
  );
});
