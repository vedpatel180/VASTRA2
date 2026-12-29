import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBattleLeaderboard,
  determineBattleWinner,
  filterBattles,
  getBattleVotePercentages,
  getEffectiveBattleStatus,
  validateBattleVote,
} from './fashionBattle.ts';
import type { FashionBattle } from '../types.ts';

function makeBattle(overrides: Partial<FashionBattle> = {}): FashionBattle {
  const now = Date.now();
  return {
    id: 'btl-test',
    title: 'Milan Monochrome',
    theme: 'Architectural Outerwear',
    category: 'Outerwear',
    description: 'Head-to-head tonal coat pairing.',
    featured: true,
    trending: true,
    startTime: new Date(now - 3600_000).toISOString(),
    endTime: new Date(now + 4 * 3600_000).toISOString(),
    status: 'live',
    entryA: {
      id: 'ent-a',
      creatorId: 'user-a',
      creatorName: 'Elena Vance',
      title: 'Charcoal Cashmere Look',
      description: 'Double-faced wool coat.',
      category: 'Outerwear',
      theme: 'Milan Monochrome',
      tags: ['wool'],
      images: ['/images/product_cashmere_overcoat_1798097181092.jpg'],
      status: 'approved',
      votesReceived: 12,
      createdAt: new Date(now - 7200_000).toISOString(),
      updatedAt: new Date(now - 3600_000).toISOString(),
    },
    entryB: {
      id: 'ent-b',
      creatorId: 'user-b',
      creatorName: 'Marco Silva',
      title: 'Olive Gabardine Look',
      description: 'Belted trench styling.',
      category: 'Outerwear',
      theme: 'Milan Monochrome',
      tags: ['trench'],
      images: ['/images/product_olive_trench_1798097182540.jpg'],
      status: 'approved',
      votesReceived: 8,
      createdAt: new Date(now - 7200_000).toISOString(),
      updatedAt: new Date(now - 3600_000).toISOString(),
    },
    votesA: 12,
    votesB: 8,
    totalVotes: 20,
    createdAt: new Date(now - 7200_000).toISOString(),
    updatedAt: new Date(now - 3600_000).toISOString(),
    ...overrides,
  };
}

test('getEffectiveBattleStatus resolves upcoming, live, ending_soon, ended, and completed', () => {
  const now = Date.now();
  assert.equal(getEffectiveBattleStatus(makeBattle({ startTime: new Date(now + 3600_000).toISOString(), endTime: new Date(now + 7200_000).toISOString() }), now), 'upcoming');
  assert.equal(getEffectiveBattleStatus(makeBattle({ endTime: new Date(now + 30 * 60_000).toISOString() }), now), 'ending_soon');
  assert.equal(getEffectiveBattleStatus(makeBattle({ endTime: new Date(now - 60_000).toISOString() }), now), 'ended');
  assert.equal(getEffectiveBattleStatus(makeBattle({ status: 'completed' }), now), 'completed');
});

test('validateBattleVote enforces auth, duplicate prevention, self-vote block, suspension, and open window', () => {
  const now = Date.now();
  const battle = makeBattle();
  assert.equal(validateBattleVote(battle, null, 'A', false, { nowMs: now }).ok, false);
  assert.equal(validateBattleVote(battle, 'user-c', 'A', true, { nowMs: now }).ok, false);
  assert.equal(validateBattleVote(battle, 'user-a', 'A', false, { nowMs: now }).ok, false);
  assert.equal(validateBattleVote(battle, 'user-c', 'A', false, { isSuspended: true, nowMs: now }).ok, false);
  assert.equal(validateBattleVote(makeBattle({ endTime: new Date(now - 1000).toISOString() }), 'user-c', 'A', false, { nowMs: now }).ok, false);
  assert.equal(validateBattleVote(battle, 'user-c', 'B', false, { nowMs: now }).ok, true);
});

test('getBattleVotePercentages and determineBattleWinner calculate shares and ties accurately', () => {
  assert.deepEqual(getBattleVotePercentages(0, 0), { pctA: 50, pctB: 50, total: 0 });
  assert.deepEqual(getBattleVotePercentages(3, 1), { pctA: 75, pctB: 25, total: 4 });
  assert.equal(determineBattleWinner(makeBattle({ votesA: 15, votesB: 9 })).winnerSide, 'A');
  assert.equal(determineBattleWinner(makeBattle({ votesA: 5, votesB: 10 })).winnerSide, 'B');
  assert.equal(determineBattleWinner(makeBattle({ votesA: 7, votesB: 7 })).winnerSide, 'tie');
});

test('buildBattleLeaderboard ranks by wins then votes and aggregates rewards', () => {
  const battle = makeBattle();
  const board = buildBattleLeaderboard(
    [battle],
    [
      {
        id: 'res-1',
        battleId: 'btl-test',
        battleTitle: 'Milan Monochrome',
        theme: 'Architectural Outerwear',
        winnerSide: 'A',
        winnerEntryId: 'ent-a',
        winnerUserId: 'user-a',
        winnerUsername: 'Elena Vance',
        votesA: 12,
        votesB: 8,
        totalVotes: 20,
        finalizedAt: new Date().toISOString(),
      },
    ],
    [
      {
        id: 'rwd-1',
        userId: 'user-a',
        username: 'Elena Vance',
        battleId: 'btl-test',
        battleTitle: 'Milan Monochrome',
        badge: 'Fashion Champion',
        points: 250,
        issuedAt: new Date().toISOString(),
      },
    ],
    'all_time',
  );
  assert.equal(board[0].userId, 'user-a');
  assert.equal(board[0].rank, 1);
  assert.equal(board[0].totalWins, 1);
  assert.equal(board[0].rewardPoints, 250);
  assert.ok(board[0].badges.includes('Fashion Champion'));
});

test('filterBattles filters by category, status, and search query', () => {
  const live = makeBattle({ id: 'b1', category: 'Outerwear' });
  const ended = makeBattle({ id: 'b2', category: 'Streetwear', endTime: new Date(Date.now() - 10_000).toISOString() });
  assert.equal(filterBattles([live, ended], { category: 'Streetwear' }).length, 1);
  assert.equal(filterBattles([live, ended], { status: 'live' }).length, 1);
  assert.equal(filterBattles([live, ended], { query: 'olive' }).length, 2);
});
