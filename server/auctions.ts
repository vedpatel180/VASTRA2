import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  AUCTION_PAYMENT_DEADLINE_HOURS,
  ENDING_SOON_WINDOW_MS,
  filterAndSortAuctions,
  getEffectiveAuctionStatus,
  getMinimumNextBidCents,
  getUserBidStatus,
  isAuctionReserveMet,
  maskBidderName,
  sortBidsDescending,
  validateBidAmount,
} from '../src/lib/auctions.ts';
import type {
  AuctionBidRecord,
  AuctionDashboardData,
  AuctionListing,
  AuctionNotification,
  AuctionNotificationType,
  Order,
  PublicAuctionListing,
} from '../src/types.ts';
import { addAuditLog, loadStore, saveStore, toPublicProfile, type StoreData } from './store.ts';
import type { SessionPayload } from './auth.ts';

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

export interface RegisterAuctionRoutesOptions {
  requireUser: (req: AuthedRequest, res: Response, next: NextFunction) => void;
  requireAdmin: (req: AuthedRequest, res: Response, next: NextFunction) => void;
  extractOptionalUser: (req: Request) => SessionPayload | null;
  sanitizeImageUrl: (url: string) => string;
  rateLimit: (maxRequests: number, windowMs: number) => (req: Request, res: Response, next: NextFunction) => void;
}

// Per-auction async mutex queue so simultaneous bids are processed strictly sequentially
const auctionLocks = new Map<string, Promise<void>>();

export async function withAuctionLock<T>(auctionId: string, fn: () => Promise<T> | T): Promise<T> {
  const prev = auctionLocks.get(auctionId) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  auctionLocks.set(auctionId, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (auctionLocks.get(auctionId) === next) {
      auctionLocks.delete(auctionId);
    }
  }
}

// Server-Sent Events (SSE) broadcaster for real-time auction updates
const sseClients = new Set<Response>();

export function broadcastAuctionEvent(event: string, payload: Record<string, unknown>): void {
  if (sseClients.size === 0) return;
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of Array.from(sseClients)) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

function pushNotification(
  store: StoreData,
  params: {
    userId: string;
    type: AuctionNotificationType;
    title: string;
    message: string;
    auctionId?: string;
    auctionTitle?: string;
  },
): AuctionNotification {
  const notif: AuctionNotification = {
    id: `ntf-${crypto.randomUUID().slice(0, 12)}`,
    userId: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    auctionId: params.auctionId,
    auctionTitle: params.auctionTitle,
    read: false,
    createdAt: new Date().toISOString(),
  };
  store.auctionNotifications.unshift(notif);
  if (store.auctionNotifications.length > 500) {
    store.auctionNotifications.length = 500;
  }
  return notif;
}

/**
 * Transitions scheduled -> live, settles ended auctions (declaring winners, setting payment deadlines),
 * marks expired unpaid auction payments, and emits ending-soon notifications once per participant.
 */
export function settleExpiredAuctions(store: StoreData, nowMs: number = Date.now()): boolean {
  let changed = false;
  const closedEvents: Array<{ id: string; status: string }> = [];

  for (const auction of store.auctions) {
    const startMs = Date.parse(auction.startTime);
    const endMs = Date.parse(auction.endTime);

    // Activate scheduled auction when start time arrives
    if (auction.status === 'scheduled' && Number.isFinite(startMs) && nowMs >= startMs) {
      auction.status = 'live';
      auction.updatedAt = new Date(nowMs).toISOString();
      changed = true;
    }

    // Send "ending soon" alert once per distinct bidder when <= 2 hours left
    if (
      auction.status === 'live' &&
      Number.isFinite(endMs) &&
      endMs > nowMs &&
      endMs - nowMs <= ENDING_SOON_WINDOW_MS
    ) {
      const notified = new Set(auction.endingSoonNotifiedFor ?? []);
      const bidderIds = new Set(
        store.auctionBids
          .filter((b) => b.auctionId === auction.id && !b.bidderId.startsWith('seed-'))
          .map((b) => b.bidderId),
      );
      let added = false;
      for (const uid of bidderIds) {
        if (!notified.has(uid)) {
          notified.add(uid);
          added = true;
          pushNotification(store, {
            userId: uid,
            type: 'ending_soon',
            title: 'Auction ending soon',
            message: `"${auction.title}" closes in under 2 hours. Current bid: $${(auction.currentBidCents / 100).toFixed(2)}.`,
            auctionId: auction.id,
            auctionTitle: auction.title,
          });
        }
      }
      if (added) {
        auction.endingSoonNotifiedFor = Array.from(notified);
        changed = true;
      }
    }

    // Close live auction once end time is reached
    if (auction.status === 'live' && Number.isFinite(endMs) && nowMs >= endMs) {
      const nextStatus = getEffectiveAuctionStatus(auction, nowMs);
      auction.status = nextStatus;
      auction.updatedAt = new Date(nowMs).toISOString();
      changed = true;

      const distinctBidders = new Set(
        store.auctionBids.filter((b) => b.auctionId === auction.id).map((b) => b.bidderId),
      );

      if (nextStatus === 'sold' && auction.highestBidderId) {
        auction.winnerId = auction.highestBidderId;
        auction.winnerLabel = auction.highestBidderLabel || maskBidderName('', auction.highestBidderId);
        auction.winningBidCents = auction.currentBidCents;
        auction.paymentStatus = 'unpaid';
        auction.paymentDeadline = new Date(nowMs + AUCTION_PAYMENT_DEADLINE_HOURS * 3600_000).toISOString();

        pushNotification(store, {
          userId: auction.winnerId,
          type: 'auction_won',
          title: 'You won the auction',
          message: `Congratulations! You won "${auction.title}" at $${(auction.winningBidCents / 100).toFixed(2)}. Please complete payment within 48 hours.`,
          auctionId: auction.id,
          auctionTitle: auction.title,
        });

        for (const uid of distinctBidders) {
          if (uid !== auction.winnerId && !uid.startsWith('seed-')) {
            pushNotification(store, {
              userId: uid,
              type: 'auction_lost',
              title: 'Auction ended',
              message: `"${auction.title}" closed at $${(auction.winningBidCents / 100).toFixed(2)}. Better luck on the next drop.`,
              auctionId: auction.id,
              auctionTitle: auction.title,
            });
          }
        }
      } else {
        // Reserve not met or no bids
        for (const uid of distinctBidders) {
          if (!uid.startsWith('seed-')) {
            pushNotification(store, {
              userId: uid,
              type: 'auction_lost',
              title: 'Auction closed without sale',
              message:
                nextStatus === 'unsold'
                  ? `"${auction.title}" ended without meeting the seller's reserve price.`
                  : `"${auction.title}" ended with no winning bids.`,
              auctionId: auction.id,
              auctionTitle: auction.title,
            });
          }
        }
      }

      closedEvents.push({ id: auction.id, status: auction.status });
    }

    // Mark overdue unpaid winner payments as expired
    if (
      auction.status === 'sold' &&
      (auction.paymentStatus === 'unpaid' || auction.paymentStatus === 'failed') &&
      auction.paymentDeadline &&
      nowMs > Date.parse(auction.paymentDeadline)
    ) {
      auction.paymentStatus = 'expired';
      auction.updatedAt = new Date(nowMs).toISOString();
      changed = true;
      if (auction.winnerId && !auction.winnerId.startsWith('seed-')) {
        pushNotification(store, {
          userId: auction.winnerId,
          type: 'payment_failed',
          title: 'Auction payment deadline expired',
          message: `The payment window for "${auction.title}" has expired. Contact concierge for assistance.`,
          auctionId: auction.id,
          auctionTitle: auction.title,
        });
      }
    }
  }

  for (const ev of closedEvents) {
    broadcastAuctionEvent('auction_closed', ev);
  }
  return changed;
}

export function toPublicAuction(
  auction: AuctionListing,
  store: StoreData,
  viewerUserId: string | null = null,
  nowMs: number = Date.now(),
): PublicAuctionListing {
  const {
    reservePriceCents: _reservePriceCents,
    highestBidderId,
    winnerId,
    endingSoonNotifiedFor: _notified,
    ...rest
  } = auction;

  const myBids = viewerUserId
    ? store.auctionBids.filter((b) => b.auctionId === auction.id && b.bidderId === viewerUserId)
    : [];
  const userHighestBidCents = myBids.length > 0 ? Math.max(...myBids.map((b) => b.amountCents)) : null;

  return {
    ...rest,
    status: getEffectiveAuctionStatus(auction, nowMs),
    hasReserve: Boolean(auction.reservePriceCents && auction.reservePriceCents > 0),
    reserveMet: isAuctionReserveMet(auction),
    isSeller: Boolean(viewerUserId && auction.sellerId === viewerUserId),
    isHighestBidder: Boolean(viewerUserId && highestBidderId === viewerUserId),
    isWinner: Boolean(viewerUserId && winnerId === viewerUserId),
    userHighestBidCents,
    userBidStatus: getUserBidStatus(auction, viewerUserId, myBids.length > 0, nowMs),
  };
}

export interface PlaceBidResult {
  ok: boolean;
  status: number;
  error?: string;
  auction?: AuctionListing;
  bid?: AuctionBidRecord;
}

/**
 * Pure serialized bid processor (always executed inside withAuctionLock for atomicity).
 */
export async function placeBidAtomic(
  store: StoreData,
  params: {
    auctionId: string;
    bidderId: string;
    bidderName: string;
    amountCents: number;
    isSuspended?: boolean;
    nowMs?: number;
  },
): Promise<PlaceBidResult> {
  return withAuctionLock(params.auctionId, () => {
    const nowMs = params.nowMs ?? Date.now();
    settleExpiredAuctions(store, nowMs);

    const auction = store.auctions.find((a) => a.id === params.auctionId);
    if (!auction) {
      return { ok: false, status: 404, error: 'Auction listing not found.' };
    }

    const validation = validateBidAmount(
      auction,
      params.bidderId,
      params.amountCents,
      nowMs,
      { isSuspended: params.isSuspended },
    );
    if (!validation.ok) {
      return { ok: false, status: 400, error: validation.error };
    }

    const prevHighestBidderId = auction.highestBidderId;
    const bidderLabel = maskBidderName(params.bidderName, params.bidderId);
    const nowIso = new Date(nowMs).toISOString();

    const bid: AuctionBidRecord = {
      id: `bid-${crypto.randomUUID().slice(0, 12)}`,
      auctionId: auction.id,
      bidderId: params.bidderId,
      bidderLabel,
      amountCents: params.amountCents,
      createdAt: nowIso,
    };

    store.auctionBids.unshift(bid);
    const uniqueBidders = new Set(
      store.auctionBids.filter((b) => b.auctionId === auction.id).map((b) => b.bidderId),
    );

    auction.currentBidCents = params.amountCents;
    auction.bidCount = store.auctionBids.filter((b) => b.auctionId === auction.id).length;
    auction.bidderCount = uniqueBidders.size;
    auction.highestBidderId = params.bidderId;
    auction.highestBidderLabel = bidderLabel;
    auction.reserveMet = isAuctionReserveMet(auction);
    auction.updatedAt = nowIso;

    pushNotification(store, {
      userId: params.bidderId,
      type: 'bid_placed',
      title: 'Bid placed',
      message: `Your bid of $${(params.amountCents / 100).toFixed(2)} on "${auction.title}" is currently leading.`,
      auctionId: auction.id,
      auctionTitle: auction.title,
    });

    if (prevHighestBidderId && prevHighestBidderId !== params.bidderId && !prevHighestBidderId.startsWith('seed-')) {
      pushNotification(store, {
        userId: prevHighestBidderId,
        type: 'outbid',
        title: 'You have been outbid',
        message: `A new bid of $${(params.amountCents / 100).toFixed(2)} was placed on "${auction.title}".`,
        auctionId: auction.id,
        auctionTitle: auction.title,
      });
    }

    if (auction.sellerId && !auction.sellerId.startsWith('vastra-') && auction.sellerId !== params.bidderId) {
      pushNotification(store, {
        userId: auction.sellerId,
        type: 'new_bid_received',
        title: 'New bid on your auction',
        message: `${bidderLabel} bid $${(params.amountCents / 100).toFixed(2)} on "${auction.title}".`,
        auctionId: auction.id,
        auctionTitle: auction.title,
      });
    }

    saveStore(store);

    broadcastAuctionEvent('bid_placed', {
      auctionId: auction.id,
      currentBidCents: auction.currentBidCents,
      bidCount: auction.bidCount,
      bidderCount: auction.bidderCount,
      highestBidderLabel: auction.highestBidderLabel,
      reserveMet: auction.reserveMet,
      minimumNextBidCents: getMinimumNextBidCents(auction),
      bid: {
        id: bid.id,
        bidderLabel: bid.bidderLabel,
        amountCents: bid.amountCents,
        createdAt: bid.createdAt,
      },
    });

    return { ok: true, status: 201, auction, bid };
  });
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 56);
  return `${base || 'auction-lot'}-${crypto.randomUUID().slice(0, 6)}`;
}

const createAuctionSchema = z.object({
  title: z.string().trim().min(4).max(120),
  brand: z.string().trim().min(2).max(60),
  category: z.string().trim().min(2).max(50),
  size: z.string().trim().min(1).max(20),
  condition: z.enum(['New', 'Like New', 'Used']),
  description: z.string().trim().min(15).max(1500),
  fabric: z.string().trim().max(160).optional().default(''),
  color: z.string().trim().max(60).optional().default(''),
  origin: z.string().trim().max(80).optional().default(''),
  images: z.array(z.string().trim().min(1).max(450_000)).min(1).max(5),
  retailPriceCents: z.number().int().min(0).max(10_000_000).optional().default(0),
  startingBidCents: z.number().int().min(500).max(10_000_000),
  minIncrementCents: z.number().int().min(100).max(1_000_000),
  durationHours: z.number().int().min(1).max(720),
  reservePriceCents: z.number().int().min(500).max(10_000_000).nullable().optional(),
});

const auctionPaySchema = z.object({
  paymentMethod: z.enum(['card_sandbox', 'upi_sandbox']),
  simulateFailure: z.boolean().optional().default(false),
  shippingAddress: z.object({
    label: z.string().trim().min(1).max(40).default('Shipping'),
    recipientName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(6).max(30),
    line1: z.string().trim().min(3).max(200),
    line2: z.string().trim().max(200).optional().default(''),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(1).max(80),
    postalCode: z.string().trim().min(3).max(24),
    country: z.string().trim().min(2).max(80),
  }),
});

export function registerAuctionRoutes(app: Express, opts: RegisterAuctionRoutesOptions): void {
  const { requireUser, requireAdmin, extractOptionalUser, sanitizeImageUrl, rateLimit } = opts;

  // Periodic background settlement on persistent Node servers (skipped on serverless Vercel)
  if (!process.env.VERCEL) {
    const interval = setInterval(() => {
      try {
        const store = loadStore();
        if (settleExpiredAuctions(store)) {
          saveStore(store);
        }
      } catch {
        // ignore transient settlement errors
      }
    }, 30_000);
    interval.unref?.();
  }

  // Real-time Server-Sent Events stream for live bid updates
  app.get('/api/auctions/stream', (_req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25_000);
    keepAlive.unref?.();

    _req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Public auction catalog
  app.get('/api/auctions', (req, res) => {
    const store = loadStore();
    if (settleExpiredAuctions(store)) {
      saveStore(store);
    }
    const viewer = extractOptionalUser(req);
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const status = (typeof req.query.status === 'string' ? req.query.status : 'all') as
      | 'all'
      | 'live'
      | 'scheduled'
      | 'ended';
    const sort = (typeof req.query.sort === 'string' ? req.query.sort : 'ending_soon') as
      | 'ending_soon'
      | 'highest_bid'
      | 'lowest_bid'
      | 'newest'
      | 'most_bids';
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const minPriceCents = req.query.minPrice ? Math.max(0, Math.round(Number(req.query.minPrice) * 100)) : null;
    const maxPriceCents = req.query.maxPrice ? Math.max(0, Math.round(Number(req.query.maxPrice) * 100)) : null;

    const publicList = store.auctions.map((a) => toPublicAuction(a, store, viewer?.sub ?? null));
    const filtered = filterAndSortAuctions(publicList, {
      category,
      status,
      sort,
      query,
      minPriceCents: Number.isFinite(minPriceCents as number) ? minPriceCents : null,
      maxPriceCents: Number.isFinite(maxPriceCents as number) ? maxPriceCents : null,
    });

    res.json({ auctions: filtered, serverTime: new Date().toISOString() });
  });

  // Public auction details + masked bid history
  app.get('/api/auctions/:id', (req, res) => {
    const store = loadStore();
    if (settleExpiredAuctions(store)) {
      saveStore(store);
    }
    const viewer = extractOptionalUser(req);
    const auction = store.auctions.find(
      (a) => a.id === req.params.id || a.slug === req.params.id,
    );
    if (!auction) {
      res.status(404).json({ error: 'Auction listing not found.' });
      return;
    }
    const isSellerOrAdmin =
      (viewer?.role === 'admin') || (viewer?.sub && viewer.sub === auction.sellerId);
    if (
      (auction.status === 'pending_approval' || auction.status === 'rejected' || auction.status === 'removed') &&
      !isSellerOrAdmin
    ) {
      res.status(404).json({ error: 'This auction listing is not publicly available.' });
      return;
    }

    const bids = sortBidsDescending(
      store.auctionBids.filter((b) => b.auctionId === auction.id),
    ).map((b) => ({
      id: b.id,
      auctionId: b.auctionId,
      bidderId: b.bidderId === viewer?.sub ? b.bidderId : 'hidden',
      bidderLabel: b.bidderId === viewer?.sub ? `${b.bidderLabel} (You)` : b.bidderLabel,
      amountCents: b.amountCents,
      createdAt: b.createdAt,
      isCurrentUser: Boolean(viewer?.sub && b.bidderId === viewer.sub),
    }));

    res.json({
      auction: toPublicAuction(auction, store, viewer?.sub ?? null),
      bids,
      serverTime: new Date().toISOString(),
    });
  });

  // Place bid (atomic + server-validated)
  app.post('/api/auctions/:id/bids', requireUser, rateLimit(30, 60_000), async (req: AuthedRequest, res) => {
    const parsed = z
      .object({
        amountCents: z.number().int().min(100).max(50_000_000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid bid amount.' });
      return;
    }

    const store = loadStore();
    const user = store.users.find((u) => u.id === req.session!.sub);
    if (!user) {
      res.status(401).json({ error: 'Account not found. Please sign in again.' });
      return;
    }

    const result = await placeBidAtomic(store, {
      auctionId: req.params.id,
      bidderId: user.id,
      bidderName: user.fullName || user.email.split('@')[0] || 'Client',
      amountCents: parsed.data.amountCents,
      isSuspended: Boolean(user.suspended),
    });

    if (!result.ok || !result.auction || !result.bid) {
      res.status(result.status).json({ error: result.error || 'Could not place bid.' });
      return;
    }

    const bids = sortBidsDescending(
      store.auctionBids.filter((b) => b.auctionId === result.auction!.id),
    ).map((b) => ({
      id: b.id,
      auctionId: b.auctionId,
      bidderId: b.bidderId === user.id ? b.bidderId : 'hidden',
      bidderLabel: b.bidderId === user.id ? `${b.bidderLabel} (You)` : b.bidderLabel,
      amountCents: b.amountCents,
      createdAt: b.createdAt,
      isCurrentUser: b.bidderId === user.id,
    }));

    res.status(201).json({
      auction: toPublicAuction(result.auction, store, user.id),
      bid: {
        ...result.bid,
        isCurrentUser: true,
        bidderLabel: `${result.bid.bidderLabel} (You)`,
      },
      bids,
    });
  });

  // Submit new clothing listing for admin approval ("Sell Through Auction")
  app.post('/api/auctions', requireUser, rateLimit(15, 60_000), (req: AuthedRequest, res) => {
    const parsed = createAuctionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required auction listing fields (description 15+ chars, at least 1 image, valid starting bid and duration).' });
      return;
    }

    const store = loadStore();
    const user = store.users.find((u) => u.id === req.session!.sub);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'Your account is suspended and cannot submit auction listings.' });
      return;
    }

    const d = parsed.data;
    if (d.reservePriceCents != null && d.reservePriceCents < d.startingBidCents) {
      res.status(400).json({ error: 'Reserve price must be greater than or equal to the starting bid.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const endIso = new Date(Date.now() + d.durationHours * 3600_000).toISOString();
    const id = `auc-${crypto.randomUUID().slice(0, 8)}`;

    const auction: AuctionListing = {
      id,
      slug: slugifyTitle(d.title),
      sellerId: user.id,
      sellerName: maskBidderName(user.fullName || user.email.split('@')[0], user.id),
      title: d.title,
      brand: d.brand,
      category: d.category,
      size: d.size,
      condition: d.condition,
      description: d.description,
      fabric: d.fabric,
      color: d.color,
      origin: d.origin,
      images: d.images.map(sanitizeImageUrl),
      objectPosition:
        d.category === 'Accessories' || d.category === 'Footwear' ? '50% 50%' : '50% 18%',
      retailPriceCents: d.retailPriceCents > 0 ? d.retailPriceCents : d.startingBidCents * 2,
      startingBidCents: d.startingBidCents,
      currentBidCents: d.startingBidCents,
      minIncrementCents: d.minIncrementCents,
      reservePriceCents: d.reservePriceCents ?? null,
      hasReserve: Boolean(d.reservePriceCents && d.reservePriceCents > 0),
      reserveMet: !(d.reservePriceCents && d.reservePriceCents > 0),
      startTime: nowIso,
      endTime: endIso,
      durationHours: d.durationHours,
      status: 'pending_approval',
      bidCount: 0,
      bidderCount: 0,
      highestBidderId: null,
      highestBidderLabel: null,
      paymentStatus: 'unpaid',
      endingSoonNotifiedFor: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.auctions.unshift(auction);
    addAuditLog(
      store,
      user.email || user.phone || user.id,
      'Auction Listing Submitted',
      'auction',
      auction.id,
      `Submitted "${auction.title}" for admin approval.`,
    );
    saveStore(store);

    res.status(201).json({ auction: toPublicAuction(auction, store, user.id) });
  });

  // Report suspicious auction listing
  app.post('/api/auctions/:id/report', requireUser, rateLimit(10, 60_000), (req: AuthedRequest, res) => {
    const parsed = z.object({ reason: z.string().trim().min(10).max(500) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please explain the concern in at least 10 characters.' });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.session!.sub);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'Suspended accounts cannot submit reports.' });
      return;
    }
    const auction = store.auctions.find((a) => a.id === req.params.id);
    if (!auction) {
      res.status(404).json({ error: 'Auction not found.' });
      return;
    }

    const report = {
      id: `rpt-${crypto.randomUUID().slice(0, 10)}`,
      auctionId: auction.id,
      auctionTitle: auction.title,
      reporterId: user.id,
      reporterEmail: user.email || user.phone || user.id,
      reason: parsed.data.reason,
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    store.auctionReports.unshift(report);
    addAuditLog(store, report.reporterEmail, 'Auction Reported', 'auction', auction.id, parsed.data.reason);
    saveStore(store);

    res.status(201).json({ report });
  });

  // User auction dashboard: My Bids, My Auctions, Won Auctions
  app.get('/api/account/auctions', requireUser, (req: AuthedRequest, res) => {
    const store = loadStore();
    if (settleExpiredAuctions(store)) {
      saveStore(store);
    }
    const uid = req.session!.sub;
    const nowMs = Date.now();

    const myBidByAuction = new Map<string, number>();
    for (const bid of store.auctionBids) {
      if (bid.bidderId !== uid) continue;
      const prev = myBidByAuction.get(bid.auctionId) ?? 0;
      if (bid.amountCents > prev) myBidByAuction.set(bid.auctionId, bid.amountCents);
    }

    const myBids: AuctionDashboardData['myBids'] = [];
    for (const [auctionId, myHighestBidCents] of myBidByAuction.entries()) {
      const auction = store.auctions.find((a) => a.id === auctionId);
      if (!auction) continue;
      const status = getUserBidStatus(auction, uid, true, nowMs) ?? 'outbid';
      myBids.push({
        auction: toPublicAuction(auction, store, uid, nowMs),
        myHighestBidCents,
        status,
      });
    }

    const myAuctions = store.auctions
      .filter((a) => a.sellerId === uid)
      .map((a) => toPublicAuction(a, store, uid, nowMs));

    const wonAuctions: AuctionDashboardData['wonAuctions'] = store.auctions
      .filter((a) => a.winnerId === uid && getEffectiveAuctionStatus(a, nowMs) === 'sold')
      .map((a) => ({
        auction: toPublicAuction(a, store, uid, nowMs),
        order: a.orderId ? store.orders.find((o) => o.id === a.orderId) ?? null : null,
      }));

    res.json({ myBids, myAuctions, wonAuctions });
  });

  // Winner payment & order generation (sandbox gateway — zero sensitive card details stored)
  app.post('/api/auctions/:id/pay', requireUser, rateLimit(15, 60_000), async (req: AuthedRequest, res) => {
    const parsed = auctionPaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete shipping address and select a payment method.' });
      return;
    }

    await withAuctionLock(req.params.id, () => {
      const store = loadStore();
      settleExpiredAuctions(store);

      const user = store.users.find((u) => u.id === req.session!.sub);
      if (!user) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }

      const auction = store.auctions.find((a) => a.id === req.params.id);
      if (!auction) {
        res.status(404).json({ error: 'Auction listing not found.' });
        return;
      }
      if (auction.status !== 'sold' || auction.winnerId !== user.id) {
        res.status(403).json({ error: 'Only the declared auction winner can pay for this item.' });
        return;
      }
      if (auction.paymentStatus === 'paid' && auction.orderId) {
        const existingOrder = store.orders.find((o) => o.id === auction.orderId) ?? null;
        res.json({ auction: toPublicAuction(auction, store, user.id), order: existingOrder });
        return;
      }
      if (auction.paymentStatus === 'expired') {
        res.status(409).json({ error: 'The payment deadline for this auction has expired.' });
        return;
      }

      if (parsed.data.simulateFailure) {
        auction.paymentStatus = 'failed';
        auction.updatedAt = new Date().toISOString();
        pushNotification(store, {
          userId: user.id,
          type: 'payment_failed',
          title: 'Auction payment unsuccessful',
          message: `Your payment attempt for "${auction.title}" was declined. Please retry before the deadline.`,
          auctionId: auction.id,
          auctionTitle: auction.title,
        });
        saveStore(store);
        res.status(402).json({
          error: 'Payment was declined by the sandbox gateway. Please try another method before the deadline.',
          auction: toPublicAuction(auction, store, user.id),
        });
        return;
      }

      const subtotalCents = auction.winningBidCents ?? auction.currentBidCents;
      const shippingCents = subtotalCents >= 35000 ? 0 : 1800;
      const taxCents = Math.round(subtotalCents * 0.08);
      const totalCents = subtotalCents + shippingCents + taxCents;

      const orderNumber = `VTR-AUC-${store.orderCounter + 1}`;
      store.orderCounter += 1;
      const nowIso = new Date().toISOString();
      const paymentRef = `AUC-${parsed.data.paymentMethod === 'upi_sandbox' ? 'UPI' : 'CRD'}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const order: Order = {
        id: `ord-${crypto.randomUUID().slice(0, 12)}`,
        orderNumber,
        idempotencyKey: `auction-pay-${auction.id}-${user.id}`,
        userId: user.id,
        customerEmail: user.email || `${user.id}@vastra.client`,
        shippingAddress: parsed.data.shippingAddress,
        items: [
          {
            productId: auction.id,
            variantId: `auc-${auction.size.toLowerCase()}`,
            productName: `[Auction] ${auction.title}`,
            colorName: auction.color || auction.condition,
            size: auction.size,
            image: auction.images[0] || '/images/product_cashmere_overcoat_1798097181092.jpg',
            objectPosition: auction.objectPosition || '50% 18%',
            unitPriceCents: subtotalCents,
            quantity: 1,
          },
        ],
        subtotalCents,
        discountCents: 0,
        shippingCents,
        taxCents,
        totalCents,
        couponCode: null,
        paymentMethod: parsed.data.paymentMethod,
        paymentStatus: 'paid_sandbox',
        paymentRef,
        orderStatus: 'confirmed',
        notes: `Auction win settlement for ${auction.title}`,
        orderType: 'auction',
        auctionId: auction.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.orders.unshift(order);
      auction.paymentStatus = 'paid';
      auction.paymentRef = paymentRef;
      auction.orderId = order.id;
      auction.orderNumber = order.orderNumber;
      auction.updatedAt = nowIso;

      pushNotification(store, {
        userId: user.id,
        type: 'payment_success',
        title: 'Auction payment confirmed',
        message: `Payment received for "${auction.title}". Order ${order.orderNumber} is confirmed and preparing for dispatch.`,
        auctionId: auction.id,
        auctionTitle: auction.title,
      });

      addAuditLog(
        store,
        user.email || user.phone || user.id,
        'Auction Payment Completed',
        'auction',
        auction.id,
        `Order ${order.orderNumber} paid (${paymentRef})`,
      );
      saveStore(store);

      broadcastAuctionEvent('auction_updated', { auctionId: auction.id, paymentStatus: 'paid' });
      res.status(201).json({
        auction: toPublicAuction(auction, store, user.id),
        order,
      });
    });
  });

  // Notifications
  app.get('/api/notifications', requireUser, (req: AuthedRequest, res) => {
    const store = loadStore();
    if (settleExpiredAuctions(store)) {
      saveStore(store);
    }
    const items = store.auctionNotifications
      .filter((n) => n.userId === req.session!.sub)
      .slice(0, 60);
    const unreadCount = items.filter((n) => !n.read).length;
    res.json({ notifications: items, unreadCount });
  });

  app.post('/api/notifications/:id/read', requireUser, (req: AuthedRequest, res) => {
    const store = loadStore();
    const notif = store.auctionNotifications.find(
      (n) => n.id === req.params.id && n.userId === req.session!.sub,
    );
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    notif.read = true;
    saveStore(store);
    res.json({ notification: notif });
  });

  app.post('/api/notifications/read-all', requireUser, (req: AuthedRequest, res) => {
    const store = loadStore();
    for (const n of store.auctionNotifications) {
      if (n.userId === req.session!.sub) n.read = true;
    }
    saveStore(store);
    res.json({ ok: true });
  });

  // Admin: Auction management console overview
  app.get('/api/admin/auctions', requireAdmin, (_req, res) => {
    const store = loadStore();
    if (settleExpiredAuctions(store)) {
      saveStore(store);
    }
    const bids = sortBidsDescending(store.auctionBids).slice(0, 120);
    const winners = store.auctions
      .filter((a) => a.winnerId && a.status === 'sold')
      .map((a) => ({
        auctionId: a.id,
        title: a.title,
        winnerId: a.winnerId,
        winnerLabel: a.winnerLabel,
        winningBidCents: a.winningBidCents ?? a.currentBidCents,
        paymentStatus: a.paymentStatus,
        paymentDeadline: a.paymentDeadline,
        paymentRef: a.paymentRef,
        orderNumber: a.orderNumber,
      }));
    const auctionOrders = store.orders.filter((o) => o.orderType === 'auction');

    res.json({
      stats: {
        totalListings: store.auctions.length,
        liveCount: store.auctions.filter((a) => getEffectiveAuctionStatus(a) === 'live').length,
        pendingApprovalCount: store.auctions.filter((a) => a.status === 'pending_approval').length,
        openReportsCount: store.auctionReports.filter((r) => r.status === 'open').length,
        totalBids: store.auctionBids.length,
        settledVolumeCents: store.auctions
          .filter((a) => a.paymentStatus === 'paid')
          .reduce((sum, a) => sum + (a.winningBidCents ?? a.currentBidCents), 0),
      },
      auctions: store.auctions,
      bids,
      winners,
      reports: store.auctionReports,
      transactions: auctionOrders,
      users: store.users.map(toPublicProfile),
    });
  });

  // Admin: Approve / Reject / Edit / Remove auction listing
  app.patch('/api/admin/auctions/:id', requireAdmin, (req, res) => {
    const parsed = z
      .object({
        action: z.enum(['approve', 'reject', 'remove', 'edit']).optional(),
        rejectionReason: z.string().trim().max(300).optional(),
        title: z.string().trim().min(4).max(120).optional(),
        description: z.string().trim().min(10).max(1500).optional(),
        category: z.string().trim().min(2).max(50).optional(),
        reservePriceCents: z.number().int().min(0).max(10_000_000).nullable().optional(),
        durationHours: z.number().int().min(1).max(720).optional(),
        paymentStatus: z.enum(['unpaid', 'pending', 'paid', 'failed', 'expired']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid auction update payload.' });
      return;
    }

    const store = loadStore();
    const auction = store.auctions.find((a) => a.id === req.params.id);
    if (!auction) {
      res.status(404).json({ error: 'Auction listing not found.' });
      return;
    }

    const d = parsed.data;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (d.action === 'approve') {
      const hours = d.durationHours ?? auction.durationHours ?? 72;
      auction.status = 'live';
      auction.startTime = nowIso;
      auction.endTime = new Date(nowMs + hours * 3600_000).toISOString();
      auction.durationHours = hours;
      auction.rejectionReason = undefined;
      if (auction.sellerId && !auction.sellerId.startsWith('vastra-')) {
        pushNotification(store, {
          userId: auction.sellerId,
          type: 'listing_approved',
          title: 'Auction listing approved',
          message: `Your listing "${auction.title}" is now live for ${hours} hours.`,
          auctionId: auction.id,
          auctionTitle: auction.title,
        });
      }
      addAuditLog(store, 'admin@vastra', 'Auction Approved', 'auction', auction.id, `Approved "${auction.title}"`);
    } else if (d.action === 'reject') {
      auction.status = 'rejected';
      auction.rejectionReason = d.rejectionReason || 'Listing did not meet atelier curation guidelines.';
      if (auction.sellerId && !auction.sellerId.startsWith('vastra-')) {
        pushNotification(store, {
          userId: auction.sellerId,
          type: 'listing_rejected',
          title: 'Auction listing rejected',
          message: `"${auction.title}" was not approved: ${auction.rejectionReason}`,
          auctionId: auction.id,
          auctionTitle: auction.title,
        });
      }
      addAuditLog(store, 'admin@vastra', 'Auction Rejected', 'auction', auction.id, auction.rejectionReason);
    } else if (d.action === 'remove') {
      auction.status = 'removed';
      addAuditLog(store, 'admin@vastra', 'Auction Removed', 'auction', auction.id, `Removed "${auction.title}"`);
    }

    if (d.title !== undefined) auction.title = d.title;
    if (d.description !== undefined) auction.description = d.description;
    if (d.category !== undefined) auction.category = d.category;
    if (d.reservePriceCents !== undefined) {
      auction.reservePriceCents = d.reservePriceCents && d.reservePriceCents > 0 ? d.reservePriceCents : null;
      auction.hasReserve = Boolean(auction.reservePriceCents);
      auction.reserveMet = isAuctionReserveMet(auction);
    }
    if (d.paymentStatus !== undefined) auction.paymentStatus = d.paymentStatus;
    auction.updatedAt = nowIso;

    saveStore(store);
    broadcastAuctionEvent('auction_updated', { auctionId: auction.id, status: auction.status });
    res.json({ auction });
  });

  // Admin: Resolve auction report
  app.patch('/api/admin/auctions/reports/:reportId', requireAdmin, (req, res) => {
    const parsed = z.object({ status: z.enum(['open', 'reviewed', 'dismissed', 'resolved']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid report status.' });
      return;
    }
    const store = loadStore();
    const report = store.auctionReports.find((r) => r.id === req.params.reportId);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    report.status = parsed.data.status;
    addAuditLog(store, 'admin@vastra', 'Auction Report Updated', 'auction_report', report.id, `Status set to ${report.status}`);
    saveStore(store);
    res.json({ report });
  });

  // Admin: Suspend / reinstate user account
  app.patch('/api/admin/users/:userId/suspend', requireAdmin, (req, res) => {
    const parsed = z
      .object({
        suspended: z.boolean(),
        reason: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid suspension payload.' });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.params.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.suspended = parsed.data.suspended;
    user.suspensionReason = parsed.data.suspended ? (parsed.data.reason || 'Suspended for suspicious bidding activity.') : undefined;
    addAuditLog(
      store,
      'admin@vastra',
      user.suspended ? 'User Suspended' : 'User Reinstated',
      'user',
      user.id,
      user.suspended ? (user.suspensionReason || 'Suspended') : `Reinstated ${user.email}`,
    );
    saveStore(store);
    res.json({ user: toPublicProfile(user) });
  });
}
