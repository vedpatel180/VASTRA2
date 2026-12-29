import type {
  BattleLeaderboardEntry,
  BattleResultRecord,
  BattleStatus,
  FashionBattle,
  RewardBadge,
  UserReward,
} from '../types.ts';

export const BATTLE_CATEGORIES = [
  'Quiet Luxury',
  'Streetwear',
  'Eveningwear',
  'Outerwear',
  'Tailoring',
  'Minimalist',
  'Accessories',
] as const;

export const BATTLE_THEMES = [
  'Milan Monochrome',
  'Architectural Outerwear',
  'Evening Minimalism',
  'Off-Duty Tailoring',
  'Tone-on-Tone Earth',
  'Modern Archive',
] as const;

export const BATTLE_ENDING_SOON_MS = 2 * 60 * 60 * 1000; // 2 hours

export function getEffectiveBattleStatus(
  battle: Pick<FashionBattle, 'status' | 'startTime' | 'endTime'>,
  nowMs: number = Date.now(),
): BattleStatus {
  if (battle.status === 'completed') return 'completed';
  const startMs = Date.parse(battle.startTime);
  const endMs = Date.parse(battle.endTime);
  if (Number.isFinite(endMs) && nowMs >= endMs) {
    return battle.status === 'ended' ? 'ended' : 'ended';
  }
  if (Number.isFinite(startMs) && nowMs < startMs) {
    return 'upcoming';
  }
  if (Number.isFinite(endMs) && endMs - nowMs <= BATTLE_ENDING_SOON_MS) {
    return 'ending_soon';
  }
  return 'live';
}

export function getBattleStatusLabel(status: BattleStatus): string {
  switch (status) {
    case 'upcoming':
      return 'Upcoming';
    case 'live':
      return 'Live';
    case 'ending_soon':
      return 'Ending Soon';
    case 'ended':
      return 'Ended';
    case 'completed':
      return 'Completed';
  }
}

export function getBattleVotePercentages(votesA: number, votesB: number): {
  pctA: number;
  pctB: number;
  total: number;
} {
  const safeA = Math.max(0, votesA);
  const safeB = Math.max(0, votesB);
  const total = safeA + safeB;
  if (total === 0) return { pctA: 50, pctB: 50, total: 0 };
  const pctA = Math.round((safeA / total) * 100);
  return { pctA, pctB: 100 - pctA, total };
}

export interface VoteValidationResult {
  ok: boolean;
  error?: string;
}

export function validateBattleVote(
  battle: Pick<FashionBattle, 'status' | 'startTime' | 'endTime' | 'entryA' | 'entryB'>,
  voterId: string | null | undefined,
  side: 'A' | 'B',
  alreadyVoted: boolean,
  options: { isSuspended?: boolean; nowMs?: number } = {},
): VoteValidationResult {
  if (!voterId) {
    return { ok: false, error: 'Please sign in to vote in this battle.' };
  }
  if (options.isSuspended) {
    return { ok: false, error: 'Your account is suspended and cannot vote.' };
  }
  if (alreadyVoted) {
    return { ok: false, error: 'You have already voted in this battle.' };
  }
  const effective = getEffectiveBattleStatus(battle, options.nowMs ?? Date.now());
  if (effective === 'upcoming') {
    return { ok: false, error: 'This battle has not started yet.' };
  }
  if (effective === 'ended' || effective === 'completed') {
    return { ok: false, error: 'Voting has closed for this battle.' };
  }
  const targetEntry = side === 'A' ? battle.entryA : battle.entryB;
  if (targetEntry.creatorId === voterId) {
    return { ok: false, error: 'You cannot vote for your own outfit.' };
  }
  return { ok: true };
}

export function determineBattleWinner(
  battle: Pick<FashionBattle, 'votesA' | 'votesB' | 'entryA' | 'entryB'>,
): {
  winnerSide: 'A' | 'B' | 'tie';
  winnerEntryId: string | null;
  winnerUserId: string | null;
  winnerUsername: string;
} {
  if (battle.votesA > battle.votesB) {
    return {
      winnerSide: 'A',
      winnerEntryId: battle.entryA.id,
      winnerUserId: battle.entryA.creatorId,
      winnerUsername: battle.entryA.creatorName,
    };
  }
  if (battle.votesB > battle.votesA) {
    return {
      winnerSide: 'B',
      winnerEntryId: battle.entryB.id,
      winnerUserId: battle.entryB.creatorId,
      winnerUsername: battle.entryB.creatorName,
    };
  }
  return {
    winnerSide: 'tie',
    winnerEntryId: null,
    winnerUserId: null,
    winnerUsername: 'Tie Result',
  };
}

export type LeaderboardPeriod = 'daily' | 'weekly' | 'monthly' | 'all_time';

export function buildBattleLeaderboard(
  battles: FashionBattle[],
  results: BattleResultRecord[],
  rewards: UserReward[],
  period: LeaderboardPeriod = 'all_time',
  nowMs: number = Date.now(),
): BattleLeaderboardEntry[] {
  const cutoffMs =
    period === 'daily'
      ? nowMs - 24 * 3600_000
      : period === 'weekly'
        ? nowMs - 7 * 24 * 3600_000
        : period === 'monthly'
          ? nowMs - 30 * 24 * 3600_000
          : 0;

  const map = new Map<
    string,
    {
      userId: string;
      username: string;
      totalWins: number;
      totalVotesReceived: number;
      rewardPoints: number;
      badges: Set<RewardBadge>;
    }
  >();

  const ensure = (userId: string, username: string) => {
    let rec = map.get(userId);
    if (!rec) {
      rec = {
        userId,
        username: username || 'Stylist',
        totalWins: 0,
        totalVotesReceived: 0,
        rewardPoints: 0,
        badges: new Set<RewardBadge>(),
      };
      map.set(userId, rec);
    }
    return rec;
  };

  for (const battle of battles) {
    const refMs = Date.parse(battle.updatedAt || battle.endTime || battle.createdAt);
    if (cutoffMs > 0 && Number.isFinite(refMs) && refMs < cutoffMs) continue;
    const recA = ensure(battle.entryA.creatorId, battle.entryA.creatorName);
    recA.totalVotesReceived += battle.votesA;
    const recB = ensure(battle.entryB.creatorId, battle.entryB.creatorName);
    recB.totalVotesReceived += battle.votesB;
  }

  for (const result of results) {
    const finMs = Date.parse(result.finalizedAt);
    if (cutoffMs > 0 && Number.isFinite(finMs) && finMs < cutoffMs) continue;
    if (result.winnerUserId && result.winnerSide !== 'tie') {
      const rec = ensure(result.winnerUserId, result.winnerUsername);
      rec.totalWins += 1;
    }
  }

  for (const reward of rewards) {
    const issMs = Date.parse(reward.issuedAt);
    if (cutoffMs > 0 && Number.isFinite(issMs) && issMs < cutoffMs) continue;
    const rec = ensure(reward.userId, reward.username);
    rec.rewardPoints += reward.points;
    rec.badges.add(reward.badge);
  }

  return Array.from(map.values())
    .sort((a, b) => {
      if (b.totalWins !== a.totalWins) return b.totalWins - a.totalWins;
      if (b.totalVotesReceived !== a.totalVotesReceived) {
        return b.totalVotesReceived - a.totalVotesReceived;
      }
      return b.rewardPoints - a.rewardPoints;
    })
    .map((item, idx) => ({
      rank: idx + 1,
      userId: item.userId,
      username: item.username,
      avatarInitials: getInitials(item.username),
      totalWins: item.totalWins,
      totalVotesReceived: item.totalVotesReceived,
      rewardPoints: item.rewardPoints,
      badges: Array.from(item.badges),
    }));
}

export function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function filterBattles<T extends FashionBattle>(
  battles: T[],
  options: { category?: string; status?: string; query?: string } = {},
  nowMs: number = Date.now(),
): T[] {
  const q = (options.query || '').trim().toLowerCase();
  const cat = (options.category || 'all').toLowerCase();
  const status = (options.status || 'all').toLowerCase();

  return battles.filter((b) => {
    const effective = getEffectiveBattleStatus(b, nowMs);
    if (cat !== 'all' && b.category.toLowerCase() !== cat) return false;
    if (status !== 'all') {
      if (status === 'live' && effective !== 'live' && effective !== 'ending_soon') return false;
      if (status === 'ending_soon' && effective !== 'ending_soon') return false;
      if (status === 'upcoming' && effective !== 'upcoming') return false;
      if (status === 'ended' && effective !== 'ended' && effective !== 'completed') return false;
    }
    if (q) {
      const hay = `${b.title} ${b.theme} ${b.category} ${b.entryA.title} ${b.entryB.title} ${b.entryA.creatorName} ${b.entryB.creatorName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
