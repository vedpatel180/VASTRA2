import assert from 'node:assert/strict';
import test from 'node:test';
import {
  castBattleVoteAtomic,
  finalizeBattleInternal,
  issueBattleRewardsInternal,
  withBattleLock,
} from './fashion-battle.ts';
import { createSeedCommunityData } from './fashion-community-seed.ts';
import { acceptSwapRequestAtomic, withSwapLock } from './fashion-swap.ts';
import { computeSwapTransactionStage } from '../src/lib/fashionSwap.ts';
import type { StoreData } from './store.ts';

function makeStore(): StoreData {
  const community = createSeedCommunityData();
  return {
    products: [],
    coupons: [],
    users: [
      {
        id: 'usr-alice',
        email: 'alice@example.com',
        passwordHash: '',
        fullName: 'Alice Mercer',
        phone: '',
        role: 'customer',
        emailVerified: true,
        notificationOrders: true,
        notificationPromos: false,
        addresses: [],
        wishlist: [],
        cart: [],
        createdAt: new Date().toISOString(),
      },
      {
        id: 'usr-bob',
        email: 'bob@example.com',
        passwordHash: '',
        fullName: 'Bob Laurent',
        phone: '',
        role: 'customer',
        emailVerified: true,
        notificationOrders: true,
        notificationPromos: false,
        addresses: [],
        wishlist: [],
        cart: [],
        createdAt: new Date().toISOString(),
      },
    ],
    orders: [],
    reviews: [],
    returns: [],
    supportRequests: [],
    backInStock: [],
    newsletter: [],
    auditLogs: [],
    adminCredentialHash: null,
    orderCounter: 1000,
    auctions: [],
    auctionBids: [],
    auctionNotifications: [],
    auctionReports: [],
    battles: community.battles,
    battleEntries: community.battleEntries,
    battleVotes: [],
    battleResults: community.battleResults,
    userRewards: community.userRewards,
    swapListings: community.swapListings,
    swapRequests: [],
    swapMessages: [],
    swapTransactions: community.swapTransactions,
    swapReviews: community.swapReviews,
    communityNotifications: [],
    communityReports: [],
  };
}

test('castBattleVoteAtomic prevents duplicate concurrent votes under mutex', async () => {
  const store = makeStore();
  const battle = store.battles[0];
  const initialVotesA = battle.votesA;

  const [r1, r2] = await Promise.all([
    withBattleLock(`b:${battle.id}`, () =>
      castBattleVoteAtomic(store, { battleId: battle.id, voterId: 'usr-alice', side: 'A' }),
    ),
    withBattleLock(`b:${battle.id}`, () =>
      castBattleVoteAtomic(store, { battleId: battle.id, voterId: 'usr-alice', side: 'B' }),
    ),
  ]);

  assert.equal([r1.ok, r2.ok].filter(Boolean).length, 1);
  assert.equal(battle.votesA, initialVotesA + 1);
  assert.equal(store.battleVotes.length, 1);
});

test('castBattleVoteAtomic blocks self-voting', () => {
  const store = makeStore();
  const battle = store.battles[0];
  battle.entryA.creatorId = 'usr-alice';
  const result = castBattleVoteAtomic(store, { battleId: battle.id, voterId: 'usr-alice', side: 'A' });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /own outfit/i);
  }
});

test('finalizeBattleInternal and issueBattleRewardsInternal grant coupon and finalist points once', () => {
  const store = makeStore();
  const battle = store.battles[0];
  battle.entryA.creatorId = 'usr-alice';
  battle.entryA.creatorName = 'Alice Mercer';
  battle.entryB.creatorId = 'usr-bob';
  battle.entryB.creatorName = 'Bob Laurent';
  battle.votesA = 120;
  battle.votesB = 80;
  battle.totalVotes = 200;

  const fin = finalizeBattleInternal(store, battle, 'admin@vastra');
  assert.equal(fin.created, true);
  assert.equal(fin.result.winnerUserId, 'usr-alice');

  const firstIssue = issueBattleRewardsInternal(store, battle, 'admin@vastra', {
    badge: 'Weekly Winner',
    points: 500,
    couponPercent: 20,
  });
  assert.equal(firstIssue.length, 2);
  assert.equal(store.coupons.length, 1);
  assert.equal(store.coupons[0].discountValue, 20);

  // Calling twice must be idempotent
  const secondIssue = issueBattleRewardsInternal(store, battle, 'admin@vastra');
  assert.equal(secondIssue.length, 2);
  assert.equal(store.coupons.length, 1);
});

test('acceptSwapRequestAtomic prevents double-booking a listing across concurrent accepts', async () => {
  const store = makeStore();
  const target = store.swapListings[0];
  target.ownerId = 'usr-bob';
  target.ownerName = 'Bob Laurent';
  target.status = 'available';

  const offer1 = store.swapListings[1];
  offer1.ownerId = 'usr-alice';
  offer1.ownerName = 'Alice Mercer';
  offer1.status = 'available';

  const offer2 = store.swapListings[2];
  offer2.ownerId = 'usr-alice';
  offer2.ownerName = 'Alice Mercer';
  offer2.status = 'available';

  store.swapRequests.push(
    {
      id: 'srq-1',
      targetListingId: target.id,
      targetListingTitle: target.title,
      targetListingImage: target.images[0],
      targetListingBrand: target.brand,
      targetListingSize: target.size,
      targetOwnerId: 'usr-bob',
      targetOwnerName: 'Bob Laurent',
      requesterId: 'usr-alice',
      requesterName: 'Alice Mercer',
      offeredListingId: offer1.id,
      offeredListingTitle: offer1.title,
      offeredListingImage: offer1.images[0],
      offeredListingBrand: offer1.brand,
      offeredListingSize: offer1.size,
      cashDiffCents: 0,
      status: 'pending',
      lastActionById: 'usr-alice',
      expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'srq-2',
      targetListingId: target.id,
      targetListingTitle: target.title,
      targetListingImage: target.images[0],
      targetListingBrand: target.brand,
      targetListingSize: target.size,
      targetOwnerId: 'usr-bob',
      targetOwnerName: 'Bob Laurent',
      requesterId: 'usr-alice',
      requesterName: 'Alice Mercer',
      offeredListingId: offer2.id,
      offeredListingTitle: offer2.title,
      offeredListingImage: offer2.images[0],
      offeredListingBrand: offer2.brand,
      offeredListingSize: offer2.size,
      cashDiffCents: 0,
      status: 'pending',
      lastActionById: 'usr-alice',
      expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  );

  const [a1, a2] = await Promise.all([
    withSwapLock('target', () => acceptSwapRequestAtomic(store, 'srq-1', 'usr-bob')),
    withSwapLock('target', () => acceptSwapRequestAtomic(store, 'srq-2', 'usr-bob')),
  ]);

  assert.equal([a1.ok, a2.ok].filter(Boolean).length, 1);
  assert.equal(target.status, 'reserved');
  assert.equal(offer1.status, 'reserved');
  assert.equal(offer2.status, 'available');
  assert.equal(store.swapRequests.find((r) => r.id === 'srq-2')?.status, 'cancelled');
});

test('dual-party confirmation required before swap transaction completes', () => {
  const tx = {
    stage: 'request_accepted' as const,
    shippingA: { carrier: 'DHL', trackingNumber: '123', submittedAt: new Date().toISOString() },
    shippingB: { carrier: 'UPS', trackingNumber: '456', submittedAt: new Date().toISOString() },
    dispatchedA: true,
    dispatchedB: true,
    deliveredA: true,
    deliveredB: true,
    confirmedReceiptA: true,
    confirmedReceiptB: false,
  };
  assert.equal(computeSwapTransactionStage(tx), 'delivery_confirmed');
  assert.equal(computeSwapTransactionStage({ ...tx, confirmedReceiptB: true }), 'completed');
});
