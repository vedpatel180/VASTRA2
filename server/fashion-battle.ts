import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  buildBattleLeaderboard,
  determineBattleWinner,
  filterBattles,
  getEffectiveBattleStatus,
  validateBattleVote,
  type LeaderboardPeriod,
} from '../src/lib/fashionBattle.ts';
import type {
  BattleDashboardData,
  BattleEntry,
  BattleResultRecord,
  CommunityNotification,
  CommunityNotificationModule,
  CommunityReport,
  FashionBattle,
  PublicFashionBattle,
  RewardBadge,
  UserReward,
} from '../src/types.ts';
import type { SessionPayload } from './auth.ts';
import { addAuditLog, loadStore, saveStore, type StoreData } from './store.ts';

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

export interface CommunityRouteOptions {
  requireUser: (req: AuthedRequest, res: Response, next: NextFunction) => void;
  requireAdmin: (req: AuthedRequest, res: Response, next: NextFunction) => void;
  extractOptionalUser: (req: Request) => SessionPayload | null;
  sanitizeImageUrl: (url: string) => string;
  rateLimit: (maxRequests: number, windowMs: number) => (req: Request, res: Response, next: NextFunction) => void;
}

const battleLocks = new Map<string, Promise<void>>();

export async function withBattleLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
  const prev = battleLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  battleLocks.set(key, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (battleLocks.get(key) === next) {
      battleLocks.delete(key);
    }
  }
}

const battleSseClients = new Set<Response>();

export function broadcastBattleEvent(event: string, payload: Record<string, unknown>): void {
  if (battleSseClients.size === 0) return;
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of Array.from(battleSseClients)) {
    try {
      res.write(frame);
    } catch {
      battleSseClients.delete(res);
    }
  }
}

export function pushCommunityNotification(
  store: StoreData,
  params: {
    userId: string;
    module: CommunityNotificationModule;
    type: string;
    title: string;
    message: string;
    entityId?: string;
  },
): CommunityNotification {
  const notif: CommunityNotification = {
    id: `cntf-${crypto.randomUUID().slice(0, 12)}`,
    userId: params.userId,
    module: params.module,
    type: params.type,
    title: params.title,
    message: params.message,
    entityId: params.entityId,
    read: false,
    createdAt: new Date().toISOString(),
  };
  store.communityNotifications.unshift(notif);
  if (store.communityNotifications.length > 600) {
    store.communityNotifications.length = 600;
  }
  return notif;
}

export function settleEndedBattles(store: StoreData, nowMs: number = Date.now()): boolean {
  let changed = false;
  for (const battle of store.battles) {
    if (battle.status === 'completed') continue;
    const effective = getEffectiveBattleStatus(battle, nowMs);
    if (battle.status !== effective) {
      battle.status = effective;
      battle.updatedAt = new Date(nowMs).toISOString();
      changed = true;
    }
  }
  return changed;
}

export function toPublicBattle(
  battle: FashionBattle,
  store: StoreData,
  userId?: string | null,
  nowMs: number = Date.now(),
): PublicFashionBattle {
  const status = getEffectiveBattleStatus(battle, nowMs);
  const vote = userId
    ? store.battleVotes.find((v) => v.battleId === battle.id && v.voterId === userId)
    : undefined;
  const userIsParticipant = Boolean(
    userId && (battle.entryA.creatorId === userId || battle.entryB.creatorId === userId),
  );
  const canVote = Boolean(
    userId &&
      !vote &&
      !userIsParticipant &&
      (status === 'live' || status === 'ending_soon'),
  );
  return {
    ...battle,
    status,
    userVotedSide: vote?.side ?? null,
    userIsParticipant,
    canVote,
  };
}

function resolveUsername(store: StoreData, userId: string, fallbackEmail?: string): string {
  const user = store.users.find((u) => u.id === userId);
  if (user?.fullName?.trim()) return user.fullName.trim();
  if (fallbackEmail) return fallbackEmail.split('@')[0];
  return 'Stylist';
}

export function finalizeBattleInternal(
  store: StoreData,
  battle: FashionBattle,
  actorEmail: string,
  nowIso: string = new Date().toISOString(),
): { result: BattleResultRecord; created: boolean } {
  const existing = store.battleResults.find((r) => r.battleId === battle.id);
  if (existing) {
    return { result: existing, created: false };
  }
  const outcome = determineBattleWinner(battle);
  battle.status = 'completed';
  battle.winnerSide = outcome.winnerSide;
  battle.winnerEntryId = outcome.winnerEntryId;
  battle.winnerUserId = outcome.winnerUserId;
  battle.winnerUsername = outcome.winnerUsername;
  battle.updatedAt = nowIso;

  const result: BattleResultRecord = {
    id: `res-${battle.id}`,
    battleId: battle.id,
    battleTitle: battle.title,
    theme: battle.theme,
    winnerSide: outcome.winnerSide,
    winnerEntryId: outcome.winnerEntryId,
    winnerUserId: outcome.winnerUserId,
    winnerUsername: outcome.winnerUsername,
    votesA: battle.votesA,
    votesB: battle.votesB,
    totalVotes: battle.totalVotes,
    finalizedAt: nowIso,
  };
  store.battleResults.unshift(result);

  if (outcome.winnerUserId && !outcome.winnerUserId.startsWith('seed-')) {
    pushCommunityNotification(store, {
      userId: outcome.winnerUserId,
      module: 'battle',
      type: 'battle_won',
      title: 'You won a Fashion Battle',
      message: `Your look won "${battle.title}" with ${Math.max(battle.votesA, battle.votesB)} votes.`,
      entityId: battle.id,
    });
  }

  addAuditLog(
    store,
    actorEmail,
    'Battle Finalized',
    'battle',
    battle.id,
    `Winner: ${outcome.winnerUsername} (${battle.votesA} vs ${battle.votesB})`,
  );
  return { result, created: true };
}

export function issueBattleRewardsInternal(
  store: StoreData,
  battle: FashionBattle,
  actorEmail: string,
  options: {
    badge?: RewardBadge;
    points?: number;
    couponPercent?: number;
  } = {},
): UserReward[] {
  if (battle.status !== 'completed') {
    finalizeBattleInternal(store, battle, actorEmail);
  }
  if (battle.rewardsIssued) {
    return store.userRewards.filter((r) => r.battleId === battle.id);
  }
  const created: UserReward[] = [];
  const nowIso = new Date().toISOString();
  const badge: RewardBadge = options.badge || 'Weekly Winner';
  const points = options.points ?? 500;
  const couponPercent = Math.min(40, Math.max(5, options.couponPercent ?? 15));

  if (battle.winnerUserId && battle.winnerSide !== 'tie') {
    const cleanCode = `BTL-${battle.id.replace(/[^a-zA-Z0-9]/g, '').slice(-5).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const reward: UserReward = {
      id: `rwd-${crypto.randomUUID().slice(0, 10)}`,
      userId: battle.winnerUserId,
      username: battle.winnerUsername || 'Winner',
      battleId: battle.id,
      battleTitle: battle.title,
      badge,
      points,
      couponCode: cleanCode,
      couponDiscountLabel: `${couponPercent}% off your next order`,
      issuedAt: nowIso,
    };
    store.userRewards.unshift(reward);
    created.push(reward);

    // Also register a real redeemable coupon in store.coupons
    if (!store.coupons.some((c) => c.code === cleanCode)) {
      store.coupons.unshift({
        code: cleanCode,
        description: `Fashion Battle reward (${battle.title}) — ${couponPercent}% off`,
        discountType: 'percent',
        discountValue: couponPercent,
        minOrderCents: 10000,
        maxDiscountCents: 15000,
        active: true,
        usageCount: 0,
      });
    }

    if (!battle.winnerUserId.startsWith('seed-')) {
      pushCommunityNotification(store, {
        userId: battle.winnerUserId,
        module: 'battle',
        type: 'reward_issued',
        title: `${badge} reward issued`,
        message: `You earned ${points} pts and coupon ${cleanCode} (${couponPercent}% off) for winning "${battle.title}".`,
        entityId: battle.id,
      });
    }
  }

  // Finalist participation points for runner-up
  const runnerUpEntry =
    battle.winnerSide === 'A'
      ? battle.entryB
      : battle.winnerSide === 'B'
        ? battle.entryA
        : null;
  if (runnerUpEntry) {
    const finalist: UserReward = {
      id: `rwd-${crypto.randomUUID().slice(0, 10)}`,
      userId: runnerUpEntry.creatorId,
      username: runnerUpEntry.creatorName,
      battleId: battle.id,
      battleTitle: battle.title,
      badge: 'Battle Finalist',
      points: Math.round(points * 0.35),
      issuedAt: nowIso,
    };
    store.userRewards.unshift(finalist);
    created.push(finalist);
    if (!runnerUpEntry.creatorId.startsWith('seed-')) {
      pushCommunityNotification(store, {
        userId: runnerUpEntry.creatorId,
        module: 'battle',
        type: 'reward_issued',
        title: 'Battle Finalist points awarded',
        message: `You earned ${finalist.points} pts for competing in "${battle.title}".`,
        entityId: battle.id,
      });
    }
  }

  battle.rewardsIssued = true;
  battle.updatedAt = nowIso;
  addAuditLog(
    store,
    actorEmail,
    'Battle Rewards Issued',
    'battle',
    battle.id,
    `Issued ${created.length} reward record(s) for ${battle.title}`,
  );
  return created;
}

export function castBattleVoteAtomic(
  store: StoreData,
  params: { battleId: string; voterId: string; side: 'A' | 'B'; nowMs?: number },
): { ok: true; battle: FashionBattle; voteId: string } | { ok: false; status: number; error: string } {
  const battle = store.battles.find((b) => b.id === params.battleId);
  if (!battle) {
    return { ok: false, status: 404, error: 'Fashion battle not found.' };
  }
  const voter = store.users.find((u) => u.id === params.voterId);
  const alreadyVoted = store.battleVotes.some(
    (v) => v.battleId === battle.id && v.voterId === params.voterId,
  );
  const validation = validateBattleVote(battle, params.voterId, params.side, alreadyVoted, {
    isSuspended: Boolean(voter?.suspended),
    nowMs: params.nowMs ?? Date.now(),
  });
  if (!validation.ok) {
    const status = validation.error?.includes('already voted') ? 409 : validation.error?.includes('sign in') ? 401 : 400;
    return { ok: false, status, error: validation.error || 'Unable to record vote.' };
  }

  const nowIso = new Date(params.nowMs ?? Date.now()).toISOString();
  const targetEntry = params.side === 'A' ? battle.entryA : battle.entryB;
  const voteId = `vot-${crypto.randomUUID().slice(0, 12)}`;
  store.battleVotes.unshift({
    id: voteId,
    battleId: battle.id,
    voterId: params.voterId,
    side: params.side,
    entryId: targetEntry.id,
    createdAt: nowIso,
  });

  if (params.side === 'A') {
    battle.votesA += 1;
    battle.entryA.votesReceived += 1;
  } else {
    battle.votesB += 1;
    battle.entryB.votesReceived += 1;
  }
  battle.totalVotes = battle.votesA + battle.votesB;
  battle.updatedAt = nowIso;

  const entryRef = store.battleEntries.find((e) => e.id === targetEntry.id);
  if (entryRef) {
    entryRef.votesReceived += 1;
    entryRef.updatedAt = nowIso;
  }

  if (!targetEntry.creatorId.startsWith('seed-') && targetEntry.creatorId !== params.voterId) {
    pushCommunityNotification(store, {
      userId: targetEntry.creatorId,
      module: 'battle',
      type: 'vote_received',
      title: 'New vote on your outfit',
      message: `Your look "${targetEntry.title}" received a new vote in "${battle.title}".`,
      entityId: battle.id,
    });
  }

  return { ok: true, battle, voteId };
}

export function registerFashionBattleRoutes(app: Express, options: CommunityRouteOptions): void {
  const { requireUser, requireAdmin, extractOptionalUser, sanitizeImageUrl, rateLimit } = options;

  // Real-time SSE stream for live vote counts and status updates
  app.get('/api/battles/stream', (_req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: {"ok":true}\n\n`);
    battleSseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        battleSseClients.delete(res);
      }
    }, 25_000);

    res.on('close', () => {
      clearInterval(heartbeat);
      battleSseClients.delete(res);
    });
  });

  // Public battle listing with filters and curated sections
  app.get('/api/battles', (req, res) => {
    const store = loadStore();
    if (settleEndedBattles(store)) saveStore(store);
    const session = extractOptionalUser(req);
    const userId = session?.role === 'customer' ? session.sub : null;

    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const query = typeof req.query.query === 'string' ? req.query.query : '';

    const allPublic = store.battles.map((b) => toPublicBattle(b, store, userId));
    const filtered = filterBattles(allPublic, { category, status, query });

    const trendingOutfits = allPublic
      .filter((b) => b.status === 'live' || b.status === 'ending_soon' || b.status === 'completed')
      .flatMap((b) => [
        { entry: b.entryA, battleId: b.id, battleTitle: b.title },
        { entry: b.entryB, battleId: b.id, battleTitle: b.title },
      ])
      .sort((a, b) => b.entry.votesReceived - a.entry.votesReceived)
      .slice(0, 6);

    const weeklyLeaderboard = buildBattleLeaderboard(
      store.battles,
      store.battleResults,
      store.userRewards,
      'weekly',
    );

    res.json({
      battles: filtered,
      featured: allPublic.filter((b) => b.featured && (b.status === 'live' || b.status === 'ending_soon')),
      live: allPublic.filter((b) => b.status === 'live' || b.status === 'ending_soon'),
      upcoming: allPublic.filter((b) => b.status === 'upcoming'),
      endingSoon: allPublic.filter((b) => b.status === 'ending_soon'),
      previousWinners: store.battleResults.slice(0, 8),
      weeklyChampions: weeklyLeaderboard.slice(0, 4),
      trendingOutfits,
    });
  });

  // Leaderboard endpoint
  app.get('/api/battles/leaderboard', (req, res) => {
    const store = loadStore();
    if (settleEndedBattles(store)) saveStore(store);
    const rawPeriod = typeof req.query.period === 'string' ? req.query.period : 'weekly';
    const allowedPeriods: LeaderboardPeriod[] = ['daily', 'weekly', 'monthly', 'all_time'];
    const period: LeaderboardPeriod = allowedPeriods.includes(rawPeriod as LeaderboardPeriod)
      ? (rawPeriod as LeaderboardPeriod)
      : 'weekly';
    const leaderboard = buildBattleLeaderboard(
      store.battles,
      store.battleResults,
      store.userRewards,
      period,
    );
    res.json({ period, leaderboard });
  });

  // Single battle arena details
  app.get('/api/battles/:id', (req, res) => {
    const store = loadStore();
    if (settleEndedBattles(store)) saveStore(store);
    const battle = store.battles.find((b) => b.id === req.params.id);
    if (!battle) {
      res.status(404).json({ error: 'Battle not found.' });
      return;
    }
    const session = extractOptionalUser(req);
    const userId = session?.role === 'customer' ? session.sub : null;
    res.json({
      battle: toPublicBattle(battle, store, userId),
      result: store.battleResults.find((r) => r.battleId === battle.id) ?? null,
    });
  });

  // Atomic vote endpoint
  app.post('/api/battles/:id/vote', requireUser, rateLimit(30, 60_000), async (req: AuthedRequest, res) => {
    const parsed = z.object({ side: z.enum(['A', 'B']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select Outfit A or Outfit B to vote.' });
      return;
    }

    const battleId = req.params.id;
    const outcome = await withBattleLock(`battle:${battleId}`, () => {
      const store = loadStore();
      settleEndedBattles(store);
      const result = castBattleVoteAtomic(store, {
        battleId,
        voterId: req.session!.sub,
        side: parsed.data.side,
      });
      if (!result.ok) return result;
      saveStore(store);
      return {
        ok: true as const,
        publicBattle: toPublicBattle(result.battle, store, req.session!.sub),
        voteId: result.voteId,
      };
    });

    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    broadcastBattleEvent('battle_updated', {
      battleId,
      votesA: outcome.publicBattle.votesA,
      votesB: outcome.publicBattle.votesB,
      totalVotes: outcome.publicBattle.totalVotes,
      status: outcome.publicBattle.status,
    });

    res.json({ battle: outcome.publicBattle, voteId: outcome.voteId });
  });

  // Submit an outfit entry (pending admin approval before public pairing)
  app.post('/api/battles/entries', requireUser, rateLimit(15, 60_000), (req: AuthedRequest, res) => {
    const parsed = z
      .object({
        title: z.string().trim().min(3).max(120),
        description: z.string().trim().min(10).max(1000),
        category: z.string().trim().min(2).max(60),
        brand: z.string().trim().max(80).optional().default(''),
        theme: z.string().trim().min(2).max(80),
        tags: z.array(z.string().trim().min(1).max(32)).max(8).optional().default([]),
        images: z.array(z.string().trim().min(1).max(450_000)).min(1).max(4),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all outfit details and attach at least one image.' });
      return;
    }

    const store = loadStore();
    const user = store.users.find((u) => u.id === req.session!.sub);
    if (user?.suspended) {
      res.status(403).json({ error: 'Your account is suspended and cannot submit entries.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const entry: BattleEntry = {
      id: `ent-${crypto.randomUUID().slice(0, 10)}`,
      battleId: null,
      creatorId: req.session!.sub,
      creatorName: resolveUsername(store, req.session!.sub, req.session!.email),
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      brand: parsed.data.brand || undefined,
      theme: parsed.data.theme,
      tags: Array.from(new Set(parsed.data.tags.map((t) => t.toLowerCase()))),
      images: parsed.data.images.map((url) => sanitizeImageUrl(url)),
      objectPosition: '50% 18%',
      status: 'pending_approval',
      votesReceived: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.battleEntries.unshift(entry);
    addAuditLog(
      store,
      req.session!.email,
      'Battle Entry Submitted',
      'battle_entry',
      entry.id,
      `${entry.title} (${entry.theme}) awaiting moderation`,
    );
    saveStore(store);

    res.status(201).json({ entry });
  });

  // User dashboard: Battle history, submissions, votes, wins, rewards
  app.get('/api/account/battles', requireUser, (req: AuthedRequest, res) => {
    const store = loadStore();
    if (settleEndedBattles(store)) saveStore(store);
    const uid = req.session!.sub;

    const mySubmissions = store.battleEntries.filter((e) => e.creatorId === uid);
    const userBattles = store.battles
      .filter((b) => b.entryA.creatorId === uid || b.entryB.creatorId === uid)
      .map((b) => toPublicBattle(b, store, uid));
    const myActiveBattles = userBattles.filter(
      (b) => b.status === 'live' || b.status === 'ending_soon' || b.status === 'upcoming',
    );
    const myBattleHistory = userBattles.filter(
      (b) => b.status === 'ended' || b.status === 'completed',
    );

    const myVotes = store.battleVotes
      .filter((v) => v.voterId === uid)
      .map((v) => {
        const b = store.battles.find((x) => x.id === v.battleId);
        return b ? { battle: toPublicBattle(b, store, uid), side: v.side, votedAt: v.createdAt } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const myWins = store.battleResults.filter((r) => r.winnerUserId === uid);
    const myRewards = store.userRewards.filter((r) => r.userId === uid);

    const payload: BattleDashboardData = {
      mySubmissions,
      myActiveBattles,
      myVotes,
      myBattleHistory,
      myWins,
      myRewards,
    };
    res.json(payload);
  });

  // Shared community notifications endpoints
  app.get('/api/community/notifications', requireUser, (req: AuthedRequest, res) => {
    const store = loadStore();
    const notifications = store.communityNotifications
      .filter((n) => n.userId === req.session!.sub)
      .slice(0, 60);
    const unreadCount = notifications.filter((n) => !n.read).length;
    res.json({ notifications, unreadCount });
  });

  app.post('/api/community/notifications/:id/read', requireUser, (req: AuthedRequest, res) => {
    const store = loadStore();
    const notif = store.communityNotifications.find(
      (n) => n.id === req.params.id && n.userId === req.session!.sub,
    );
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    notif.read = true;
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/community/notifications/read-all', requireUser, (req: AuthedRequest, res) => {
    const store = loadStore();
    for (const n of store.communityNotifications) {
      if (n.userId === req.session!.sub) n.read = true;
    }
    saveStore(store);
    res.json({ ok: true });
  });

  // Shared community report endpoint
  app.post('/api/community/reports', requireUser, rateLimit(15, 60_000), (req: AuthedRequest, res) => {
    const parsed = z
      .object({
        module: z.enum(['battle', 'swap']),
        targetType: z.enum(['battle', 'battle_entry', 'swap_listing', 'swap_transaction', 'user']),
        targetId: z.string().trim().min(1).max(120),
        targetLabel: z.string().trim().min(1).max(160),
        reason: z.string().trim().min(6).max(500),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please describe the issue (at least 6 characters).' });
      return;
    }
    const store = loadStore();
    const report: CommunityReport = {
      id: `crep-${crypto.randomUUID().slice(0, 10)}`,
      module: parsed.data.module,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      targetLabel: parsed.data.targetLabel,
      reporterId: req.session!.sub,
      reporterName: resolveUsername(store, req.session!.sub, req.session!.email),
      reason: parsed.data.reason,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    store.communityReports.unshift(report);
    addAuditLog(
      store,
      req.session!.email,
      'Community Report Submitted',
      parsed.data.targetType,
      parsed.data.targetId,
      parsed.data.reason,
    );
    saveStore(store);
    res.status(201).json({ report });
  });

  // ------------------------------------------------------------------
  // Admin Battle Management Routes
  // ------------------------------------------------------------------
  app.get('/api/admin/battles', requireAdmin, (_req, res) => {
    const store = loadStore();
    if (settleEndedBattles(store)) saveStore(store);
    res.json({
      battles: store.battles,
      entries: store.battleEntries,
      results: store.battleResults,
      rewards: store.userRewards,
      votesCount: store.battleVotes.length,
      reports: store.communityReports,
    });
  });

  app.post('/api/admin/battles', requireAdmin, (req, res) => {
    const parsed = z
      .object({
        title: z.string().trim().min(4).max(120),
        theme: z.string().trim().min(2).max(80),
        category: z.string().trim().min(2).max(60),
        description: z.string().trim().min(8).max(800),
        entryAId: z.string().trim().min(1),
        entryBId: z.string().trim().min(1),
        durationHours: z.number().int().min(1).max(336).default(48),
        startsInHours: z.number().int().min(0).max(168).default(0),
        featured: z.boolean().optional().default(false),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide valid battle details and two distinct approved entries.' });
      return;
    }
    if (parsed.data.entryAId === parsed.data.entryBId) {
      res.status(400).json({ error: 'Choose two different outfit entries for a battle.' });
      return;
    }
    const store = loadStore();
    const entryA = store.battleEntries.find((e) => e.id === parsed.data.entryAId && e.status === 'approved');
    const entryB = store.battleEntries.find((e) => e.id === parsed.data.entryBId && e.status === 'approved');
    if (!entryA || !entryB) {
      res.status(400).json({ error: 'Both selected entries must be approved first.' });
      return;
    }

    const nowMs = Date.now();
    const startMs = nowMs + parsed.data.startsInHours * 3600_000;
    const endMs = startMs + parsed.data.durationHours * 3600_000;
    const battleId = `btl-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date(nowMs).toISOString();

    const battle: FashionBattle = {
      id: battleId,
      title: parsed.data.title,
      theme: parsed.data.theme,
      category: parsed.data.category,
      description: parsed.data.description,
      featured: parsed.data.featured,
      trending: true,
      startTime: new Date(startMs).toISOString(),
      endTime: new Date(endMs).toISOString(),
      status: parsed.data.startsInHours > 0 ? 'upcoming' : 'live',
      entryA: { ...entryA, battleId, votesReceived: 0 },
      entryB: { ...entryB, battleId, votesReceived: 0 },
      votesA: 0,
      votesB: 0,
      totalVotes: 0,
      winnerSide: null,
      winnerEntryId: null,
      winnerUserId: null,
      winnerUsername: null,
      rewardsIssued: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    entryA.battleId = battleId;
    entryB.battleId = battleId;
    store.battles.unshift(battle);
    addAuditLog(store, 'admin@vastra', 'Battle Created', 'battle', battleId, `${battle.title}`);
    saveStore(store);
    broadcastBattleEvent('battle_created', { battleId });
    res.status(201).json({ battle });
  });

  app.patch('/api/admin/battles/entries/:id', requireAdmin, (req, res) => {
    const parsed = z
      .object({
        status: z.enum(['approved', 'rejected', 'removed']),
        rejectionReason: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid entry moderation payload.' });
      return;
    }
    const store = loadStore();
    const entry = store.battleEntries.find((e) => e.id === req.params.id);
    if (!entry) {
      res.status(404).json({ error: 'Outfit submission not found.' });
      return;
    }
    entry.status = parsed.data.status;
    entry.rejectionReason = parsed.data.status === 'rejected' ? parsed.data.rejectionReason : undefined;
    entry.updatedAt = new Date().toISOString();

    if (!entry.creatorId.startsWith('seed-')) {
      pushCommunityNotification(store, {
        userId: entry.creatorId,
        module: 'battle',
        type: `entry_${parsed.data.status}`,
        title: `Outfit entry ${parsed.data.status}`,
        message:
          parsed.data.status === 'approved'
            ? `"${entry.title}" was approved and is eligible for upcoming Fashion Battles.`
            : `"${entry.title}" status updated to ${parsed.data.status}.${parsed.data.rejectionReason ? ` Reason: ${parsed.data.rejectionReason}` : ''}`,
        entityId: entry.id,
      });
    }
    addAuditLog(store, 'admin@vastra', 'Battle Entry Moderated', 'battle_entry', entry.id, `Status: ${entry.status}`);
    saveStore(store);
    res.json({ entry });
  });

  app.post('/api/admin/battles/:id/finalize', requireAdmin, async (req, res) => {
    const battleId = req.params.id;
    const outcome = await withBattleLock(`battle:${battleId}`, () => {
      const store = loadStore();
      const battle = store.battles.find((b) => b.id === battleId);
      if (!battle) return { ok: false as const, error: 'Battle not found.' };
      const { result } = finalizeBattleInternal(store, battle, 'admin@vastra');
      saveStore(store);
      return { ok: true as const, battle, result };
    });
    if (!outcome.ok) {
      res.status(404).json({ error: outcome.error });
      return;
    }
    broadcastBattleEvent('battle_updated', {
      battleId,
      votesA: outcome.battle.votesA,
      votesB: outcome.battle.votesB,
      totalVotes: outcome.battle.totalVotes,
      status: outcome.battle.status,
    });
    res.json({ battle: outcome.battle, result: outcome.result });
  });

  app.post('/api/admin/battles/:id/rewards', requireAdmin, async (req, res) => {
    const parsed = z
      .object({
        badge: z.enum(['Fashion Champion', 'Weekly Winner', 'Battle Finalist', 'Style Contender']).optional(),
        points: z.number().int().min(50).max(5000).optional(),
        couponPercent: z.number().int().min(5).max(40).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reward parameters.' });
      return;
    }
    const battleId = req.params.id;
    const outcome = await withBattleLock(`battle:${battleId}`, () => {
      const store = loadStore();
      const battle = store.battles.find((b) => b.id === battleId);
      if (!battle) return { ok: false as const, error: 'Battle not found.' };
      const rewards = issueBattleRewardsInternal(store, battle, 'admin@vastra', parsed.data);
      saveStore(store);
      return { ok: true as const, battle, rewards };
    });
    if (!outcome.ok) {
      res.status(404).json({ error: outcome.error });
      return;
    }
    res.json({ battle: outcome.battle, rewards: outcome.rewards });
  });

  app.patch('/api/admin/community/reports/:id', requireAdmin, (req, res) => {
    const parsed = z.object({ status: z.enum(['open', 'reviewed', 'dismissed', 'resolved']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid report status.' });
      return;
    }
    const store = loadStore();
    const report = store.communityReports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    report.status = parsed.data.status;
    addAuditLog(store, 'admin@vastra', 'Community Report Updated', 'report', report.id, `Status: ${report.status}`);
    saveStore(store);
    res.json({ report });
  });
}
