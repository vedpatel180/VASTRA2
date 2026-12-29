import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import {
  computeSwapOwnerSummary,
  computeSwapTransactionStage,
  filterSwapListings,
  validateSwapRequestInput,
} from '../src/lib/fashionSwap.ts';
import type {
  SwapListing,
  SwapMessage,
  SwapRequest,
  SwapReview,
  SwapTransaction,
} from '../src/types.ts';
import { pushCommunityNotification, type CommunityRouteOptions } from './fashion-battle.ts';
import { addAuditLog, loadStore, saveStore, type StoreData } from './store.ts';

interface AuthedRequest extends Request {
  session?: { sub: string; email: string; role: 'customer' | 'admin' };
}

const swapLocks = new Map<string, Promise<void>>();

export async function withSwapLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
  const prev = swapLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  swapLocks.set(key, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (swapLocks.get(key) === next) {
      swapLocks.delete(key);
    }
  }
}

const swapSseClients = new Set<Response>();

export function broadcastSwapEvent(event: string, payload: Record<string, unknown>): void {
  if (swapSseClients.size === 0) return;
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of Array.from(swapSseClients)) {
    try {
      res.write(frame);
    } catch {
      swapSseClients.delete(res);
    }
  }
}

function resolveDisplayName(store: StoreData, userId: string, fallbackEmail?: string): string {
  const user = store.users.find((u) => u.id === userId);
  if (user?.fullName?.trim()) return user.fullName.trim();
  if (fallbackEmail) return fallbackEmail.split('@')[0];
  return 'Collector';
}

function attachOwnerSummaries(listings: SwapListing[], store: StoreData): SwapListing[] {
  return listings.map((item) => {
    const summary = computeSwapOwnerSummary(
      item.ownerId,
      item.ownerName,
      store.swapReviews,
      store.swapTransactions,
    );
    return {
      ...item,
      ownerRating: summary.averageRating,
      ownerCompletedSwaps: summary.completedSwaps,
    };
  });
}

function appendSwapMessage(
  store: StoreData,
  params: {
    requestId: string;
    senderId: string;
    senderName: string;
    kind: 'text' | 'counter_offer' | 'status_update';
    body: string;
    cashDiffCents?: number;
  },
): SwapMessage {
  const msg: SwapMessage = {
    id: `smsg-${crypto.randomUUID().slice(0, 12)}`,
    requestId: params.requestId,
    senderId: params.senderId,
    senderName: params.senderName,
    kind: params.kind,
    body: params.body,
    cashDiffCents: params.cashDiffCents,
    createdAt: new Date().toISOString(),
  };
  store.swapMessages.push(msg);
  if (store.swapMessages.length > 2000) {
    store.swapMessages.splice(0, store.swapMessages.length - 2000);
  }
  return msg;
}

export function acceptSwapRequestAtomic(
  store: StoreData,
  requestId: string,
  actorId: string,
): { ok: true; request: SwapRequest; transaction: SwapTransaction } | { ok: false; status: number; error: string } {
  const reqObj = store.swapRequests.find((r) => r.id === requestId);
  if (!reqObj) return { ok: false, status: 404, error: 'Swap request not found.' };

  const isTargetOwner = reqObj.targetOwnerId === actorId;
  const isRequester = reqObj.requesterId === actorId;
  if (!isTargetOwner && !isRequester) {
    return { ok: false, status: 403, error: 'Only swap participants can respond to this request.' };
  }
  if (reqObj.status === 'pending' && !isTargetOwner) {
    return { ok: false, status: 403, error: 'Only the item owner can accept a pending swap request.' };
  }
  if (reqObj.status === 'countered' && reqObj.lastActionById === actorId) {
    return { ok: false, status: 400, error: 'Waiting for the other member to respond to your counter-offer.' };
  }
  if (reqObj.status !== 'pending' && reqObj.status !== 'countered') {
    return { ok: false, status: 409, error: `Swap request is already ${reqObj.status}.` };
  }

  const targetListing = store.swapListings.find((l) => l.id === reqObj.targetListingId);
  const offeredId = reqObj.counterOffer?.offeredListingId || reqObj.offeredListingId;
  const offeredListing = store.swapListings.find((l) => l.id === offeredId);
  if (!targetListing || !offeredListing) {
    return { ok: false, status: 404, error: 'One of the swap listings no longer exists.' };
  }
  if (targetListing.status !== 'available' || offeredListing.status !== 'available') {
    return {
      ok: false,
      status: 409,
      error: 'One or both items have already been reserved for another swap.',
    };
  }

  const nowIso = new Date().toISOString();
  const agreedCash = reqObj.counterOffer?.cashDiffCents ?? reqObj.cashDiffCents;

  // Atomically reserve both listings so neither can be double-booked
  targetListing.status = 'reserved';
  targetListing.activeSwapRequestId = reqObj.id;
  targetListing.updatedAt = nowIso;

  offeredListing.status = 'reserved';
  offeredListing.activeSwapRequestId = reqObj.id;
  offeredListing.updatedAt = nowIso;

  reqObj.status = 'in_progress';
  reqObj.cashDiffCents = agreedCash;
  reqObj.lastActionById = actorId;
  reqObj.updatedAt = nowIso;

  // Cancel any competing pending/countered requests touching either reserved listing
  for (const other of store.swapRequests) {
    if (other.id === reqObj.id) continue;
    if (other.status !== 'pending' && other.status !== 'countered') continue;
    const touches =
      other.targetListingId === targetListing.id ||
      other.offeredListingId === targetListing.id ||
      other.targetListingId === offeredListing.id ||
      other.offeredListingId === offeredListing.id;
    if (touches) {
      other.status = 'cancelled';
      other.updatedAt = nowIso;
    }
  }

  const tx: SwapTransaction = {
    id: `stx-${crypto.randomUUID().slice(0, 10)}`,
    requestId: reqObj.id,
    userAId: reqObj.requesterId,
    userAName: reqObj.requesterName,
    userBId: reqObj.targetOwnerId,
    userBName: reqObj.targetOwnerName,
    listingAId: offeredListing.id,
    listingATitle: offeredListing.title,
    listingAImage: offeredListing.images[0] || '',
    listingBId: targetListing.id,
    listingBTitle: targetListing.title,
    listingBImage: targetListing.images[0] || '',
    agreedCashDiffCents: agreedCash,
    agreedTerms:
      agreedCash === 0
        ? 'Even garment exchange with tracked shipping both ways.'
        : agreedCash > 0
          ? `${reqObj.requesterName} includes $${(agreedCash / 100).toFixed(2)} cash adjustment.`
          : `${reqObj.targetOwnerName} includes $${(Math.abs(agreedCash) / 100).toFixed(2)} cash adjustment.`,
    stage: 'request_accepted',
    shippingA: null,
    shippingB: null,
    dispatchedA: false,
    dispatchedB: false,
    deliveredA: false,
    deliveredB: false,
    confirmedReceiptA: false,
    confirmedReceiptB: false,
    disputeReason: null,
    disputeReportedById: null,
    completedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  store.swapTransactions.unshift(tx);
  reqObj.transactionId = tx.id;

  const actorName = actorId === reqObj.targetOwnerId ? reqObj.targetOwnerName : reqObj.requesterName;
  appendSwapMessage(store, {
    requestId: reqObj.id,
    senderId: actorId,
    senderName: actorName,
    kind: 'status_update',
    body: `Swap accepted! Both items are now reserved. Proceed to submit shipping details to move forward.`,
  });

  const otherUserId = actorId === reqObj.requesterId ? reqObj.targetOwnerId : reqObj.requesterId;
  if (!otherUserId.startsWith('seed-')) {
    pushCommunityNotification(store, {
      userId: otherUserId,
      module: 'swap',
      type: 'swap_accepted',
      title: 'Swap request accepted',
      message: `${actorName} accepted your swap between "${offeredListing.title}" and "${targetListing.title}".`,
      entityId: reqObj.id,
    });
  }

  return { ok: true, request: reqObj, transaction: tx };
}

function isAuthorizedForRequest(reqObj: SwapRequest, session?: { sub: string; role: string } | null): boolean {
  if (!session) return false;
  if (session.role === 'admin') return true;
  return reqObj.requesterId === session.sub || reqObj.targetOwnerId === session.sub;
}

export function registerFashionSwapRoutes(app: Express, options: CommunityRouteOptions): void {
  const { requireUser, requireAdmin, extractOptionalUser, sanitizeImageUrl, rateLimit } = options;

  // Real-time SSE stream for swap updates & chat messages
  app.get('/api/swaps/stream', (_req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: {"ok":true}\n\n`);
    swapSseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        swapSseClients.delete(res);
      }
    }, 25_000);

    res.on('close', () => {
      clearInterval(heartbeat);
      swapSseClients.delete(res);
    });
  });

  // Public Swap Zone marketplace listing with filters & curated rows
  app.get('/api/swaps', (req, res) => {
    const store = loadStore();
    const minValueCents = req.query.minValueCents ? Number(req.query.minValueCents) : null;
    const maxValueCents = req.query.maxValueCents ? Number(req.query.maxValueCents) : null;
    const rawSort = typeof req.query.sort === 'string' ? req.query.sort : 'recent';
    const sort = rawSort === 'value_desc' || rawSort === 'value_asc' ? rawSort : 'recent';
    const availRaw = typeof req.query.availability === 'string' ? req.query.availability : 'all';
    const availability =
      availRaw === 'available' || availRaw === 'reserved' || availRaw === 'swapped' ? availRaw : 'all';

    const hydrated = attachOwnerSummaries(store.swapListings, store);
    const filtered = filterSwapListings(hydrated, {
      category: typeof req.query.category === 'string' ? req.query.category : 'all',
      brand: typeof req.query.brand === 'string' ? req.query.brand : '',
      size: typeof req.query.size === 'string' ? req.query.size : 'all',
      condition: typeof req.query.condition === 'string' ? req.query.condition : 'all',
      availability,
      minValueCents: Number.isFinite(minValueCents) ? minValueCents : null,
      maxValueCents: Number.isFinite(maxValueCents) ? maxValueCents : null,
      query: typeof req.query.query === 'string' ? req.query.query : '',
      sort,
    });

    const publicAll = filterSwapListings(hydrated, { sort: 'recent' });
    res.json({
      listings: filtered,
      featured: publicAll.filter((l) => l.featured && l.status === 'available').slice(0, 6),
      recent: publicAll.slice(0, 6),
      trending: publicAll.filter((l) => l.trending).slice(0, 6),
    });
  });

  // Single swap listing details + public owner summary + verified reviews (no private PII)
  app.get('/api/swaps/:id', (req, res) => {
    const store = loadStore();
    const session = extractOptionalUser(req);
    const listing = store.swapListings.find((l) => l.id === req.params.id);
    if (!listing || listing.status === 'removed') {
      res.status(404).json({ error: 'Swap listing not found.' });
      return;
    }
    const isOwnerOrAdmin = Boolean(
      session && (session.role === 'admin' || session.sub === listing.ownerId),
    );
    if ((listing.status === 'pending_approval' || listing.status === 'rejected') && !isOwnerOrAdmin) {
      res.status(404).json({ error: 'Swap listing is pending approval.' });
      return;
    }
    const ownerSummary = computeSwapOwnerSummary(
      listing.ownerId,
      listing.ownerName,
      store.swapReviews,
      store.swapTransactions,
    );
    const reviews = store.swapReviews.filter((r) => r.revieweeId === listing.ownerId).slice(0, 12);
    const myAvailableListings =
      session?.role === 'customer'
        ? store.swapListings.filter(
            (l) => l.ownerId === session.sub && l.status === 'available' && l.id !== listing.id,
          )
        : [];
    res.json({
      listing: {
        ...listing,
        ownerRating: ownerSummary.averageRating,
        ownerCompletedSwaps: ownerSummary.completedSwaps,
      },
      ownerSummary,
      reviews,
      isOwner: Boolean(session?.sub === listing.ownerId),
      myAvailableListings,
    });
  });

  // Create swap listing
  app.post('/api/swaps', requireUser, rateLimit(20, 60_000), (req: AuthedRequest, res) => {
    const parsed = z
      .object({
        title: z.string().trim().min(3).max(120),
        description: z.string().trim().min(10).max(1200),
        images: z.array(z.string().trim().min(1).max(450_000)).min(1).max(5),
        brand: z.string().trim().min(1).max(80),
        category: z.string().trim().min(2).max(60),
        size: z.string().trim().min(1).max(20),
        condition: z.enum(['New', 'Like New', 'Used']),
        originalPriceCents: z.number().int().min(0).max(5_000_000).nullable().optional(),
        estimatedValueCents: z.number().int().min(0).max(5_000_000).nullable().optional(),
        preferredCategories: z.array(z.string().trim().min(1).max(60)).max(6).optional().default([]),
        preferredSizes: z.array(z.string().trim().min(1).max(20)).max(8).optional().default([]),
        cashPreference: z.enum(['even_swap', 'open_to_cash', 'cash_required']).default('even_swap'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required item details and upload at least one image.' });
      return;
    }

    const store = loadStore();
    const user = store.users.find((u) => u.id === req.session!.sub);
    if (user?.suspended) {
      res.status(403).json({ error: 'Your account is suspended and cannot create swap listings.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const listing: SwapListing = {
      id: `swp-${crypto.randomUUID().slice(0, 10)}`,
      ownerId: req.session!.sub,
      ownerName: resolveDisplayName(store, req.session!.sub, req.session!.email),
      title: parsed.data.title,
      description: parsed.data.description,
      images: parsed.data.images.map((u) => sanitizeImageUrl(u)),
      objectPosition:
        parsed.data.category === 'Accessories' || parsed.data.category === 'Sneakers'
          ? '50% 50%'
          : '50% 18%',
      brand: parsed.data.brand,
      category: parsed.data.category,
      size: parsed.data.size,
      condition: parsed.data.condition,
      originalPriceCents: parsed.data.originalPriceCents ?? null,
      estimatedValueCents: parsed.data.estimatedValueCents ?? null,
      preferredCategories: Array.from(new Set(parsed.data.preferredCategories)),
      preferredSizes: Array.from(new Set(parsed.data.preferredSizes)),
      cashPreference: parsed.data.cashPreference,
      featured: false,
      trending: false,
      status: 'available',
      activeSwapRequestId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.swapListings.unshift(listing);
    addAuditLog(store, req.session!.email, 'Swap Listing Created', 'swap_listing', listing.id, listing.title);
    saveStore(store);
    res.status(201).json({ listing });
  });

  // Update own swap listing
  app.patch('/api/swaps/:id', requireUser, (req: AuthedRequest, res) => {
    const parsed = z
      .object({
        title: z.string().trim().min(3).max(120).optional(),
        description: z.string().trim().min(10).max(1200).optional(),
        brand: z.string().trim().min(1).max(80).optional(),
        category: z.string().trim().min(2).max(60).optional(),
        size: z.string().trim().min(1).max(20).optional(),
        condition: z.enum(['New', 'Like New', 'Used']).optional(),
        estimatedValueCents: z.number().int().min(0).max(5_000_000).nullable().optional(),
        preferredCategories: z.array(z.string().trim().min(1).max(60)).max(6).optional(),
        preferredSizes: z.array(z.string().trim().min(1).max(20)).max(8).optional(),
        cashPreference: z.enum(['even_swap', 'open_to_cash', 'cash_required']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid swap listing update.' });
      return;
    }
    const store = loadStore();
    const listing = store.swapListings.find((l) => l.id === req.params.id);
    if (!listing) {
      res.status(404).json({ error: 'Swap listing not found.' });
      return;
    }
    if (listing.ownerId !== req.session!.sub) {
      res.status(403).json({ error: 'You can only edit your own swap listings.' });
      return;
    }
    if (listing.status === 'reserved' || listing.status === 'swapped') {
      res.status(409).json({ error: 'Reserved or completed swap listings cannot be edited.' });
      return;
    }
    Object.assign(listing, parsed.data, { updatedAt: new Date().toISOString() });
    saveStore(store);
    res.json({ listing });
  });

  // Remove own swap listing
  app.delete('/api/swaps/:id', requireUser, (req: AuthedRequest, res) => {
    const store = loadStore();
    const listing = store.swapListings.find((l) => l.id === req.params.id);
    if (!listing) {
      res.status(404).json({ error: 'Swap listing not found.' });
      return;
    }
    if (listing.ownerId !== req.session!.sub) {
      res.status(403).json({ error: 'You can only remove your own swap listings.' });
      return;
    }
    if (listing.status === 'reserved' || listing.status === 'swapped') {
      res.status(409).json({ error: 'Cannot remove an item currently reserved in an active swap.' });
      return;
    }
    listing.status = 'removed';
    listing.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ ok: true });
  });

  // Send a Swap Request
  app.post('/api/swaps/requests', requireUser, rateLimit(20, 60_000), async (req: AuthedRequest, res) => {
    const parsed = z
      .object({
        targetListingId: z.string().trim().min(1).max(120),
        offeredListingId: z.string().trim().min(1).max(120),
        cashDiffCents: z.number().int().min(-500_000).max(500_000).optional().default(0),
        note: z.string().trim().max(500).optional().default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Choose an item to offer and optional cash difference.' });
      return;
    }

    const lockKey = [parsed.data.targetListingId, parsed.data.offeredListingId].sort().join(':');
    const outcome = await withSwapLock(`req:${lockKey}`, () => {
      const store = loadStore();
      const requester = store.users.find((u) => u.id === req.session!.sub);
      const targetListing = store.swapListings.find((l) => l.id === parsed.data.targetListingId);
      const offeredListing = store.swapListings.find((l) => l.id === parsed.data.offeredListingId);
      const hasDuplicateActive = store.swapRequests.some(
        (r) =>
          (r.status === 'pending' || r.status === 'countered' || r.status === 'accepted' || r.status === 'in_progress') &&
          ((r.targetListingId === parsed.data.targetListingId && r.offeredListingId === parsed.data.offeredListingId) ||
            (r.targetListingId === parsed.data.offeredListingId && r.offeredListingId === parsed.data.targetListingId)),
      );
      const valid = validateSwapRequestInput({
        requesterId: req.session!.sub,
        isSuspended: Boolean(requester?.suspended),
        targetListing,
        offeredListing,
        hasDuplicateActive,
      });
      if (!valid.ok) {
        return { ok: false as const, status: valid.error?.includes('already exists') ? 409 : 400, error: valid.error! };
      }

      const nowIso = new Date().toISOString();
      const requesterName = resolveDisplayName(store, req.session!.sub, req.session!.email);
      const swapReq: SwapRequest = {
        id: `srq-${crypto.randomUUID().slice(0, 10)}`,
        targetListingId: targetListing!.id,
        targetListingTitle: targetListing!.title,
        targetListingImage: targetListing!.images[0] || '',
        targetListingBrand: targetListing!.brand,
        targetListingSize: targetListing!.size,
        targetOwnerId: targetListing!.ownerId,
        targetOwnerName: targetListing!.ownerName,
        requesterId: req.session!.sub,
        requesterName,
        offeredListingId: offeredListing!.id,
        offeredListingTitle: offeredListing!.title,
        offeredListingImage: offeredListing!.images[0] || '',
        offeredListingBrand: offeredListing!.brand,
        offeredListingSize: offeredListing!.size,
        cashDiffCents: parsed.data.cashDiffCents,
        note: parsed.data.note || undefined,
        status: 'pending',
        lastActionById: req.session!.sub,
        counterOffer: null,
        transactionId: null,
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000).toISOString(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.swapRequests.unshift(swapReq);

      appendSwapMessage(store, {
        requestId: swapReq.id,
        senderId: req.session!.sub,
        senderName: requesterName,
        kind: 'status_update',
        body: `Swap proposed: ${offeredListing!.title} (${offeredListing!.size}) for ${targetListing!.title} (${targetListing!.size})${parsed.data.cashDiffCents ? ` · Cash adjustment: $${(parsed.data.cashDiffCents / 100).toFixed(2)}` : ''}.`,
        cashDiffCents: parsed.data.cashDiffCents || undefined,
      });
      if (parsed.data.note) {
        appendSwapMessage(store, {
          requestId: swapReq.id,
          senderId: req.session!.sub,
          senderName: requesterName,
          kind: 'text',
          body: parsed.data.note,
        });
      }

      if (!targetListing!.ownerId.startsWith('seed-')) {
        pushCommunityNotification(store, {
          userId: targetListing!.ownerId,
          module: 'swap',
          type: 'swap_request_received',
          title: 'New swap request received',
          message: `${requesterName} offered "${offeredListing!.title}" for your "${targetListing!.title}".`,
          entityId: swapReq.id,
        });
      }

      saveStore(store);
      return { ok: true as const, request: swapReq };
    });

    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    broadcastSwapEvent('swap_request_updated', { requestId: outcome.request.id, status: outcome.request.status });
    res.status(201).json({ request: outcome.request });
  });

  // Accept / Reject / Counter / Cancel Swap Request
  app.patch('/api/swaps/requests/:id', requireUser, async (req: AuthedRequest, res) => {
    const parsed = z
      .object({
        action: z.enum(['accept', 'accept_counter', 'reject', 'counter', 'cancel']),
        cashDiffCents: z.number().int().min(-500_000).max(500_000).optional(),
        note: z.string().trim().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid swap request action.' });
      return;
    }
    const requestId = req.params.id;
    const outcome = await withSwapLock(`accept:${requestId}`, () => {
      const store = loadStore();
      const reqObj = store.swapRequests.find((r) => r.id === requestId);
      if (!reqObj) return { ok: false as const, status: 404, error: 'Swap request not found.' };
      if (!isAuthorizedForRequest(reqObj, req.session)) {
        return { ok: false as const, status: 403, error: 'Not authorized for this swap request.' };
      }

      const actorId = req.session!.sub;
      const actorName = resolveDisplayName(store, actorId, req.session!.email);
      const otherUserId = actorId === reqObj.requesterId ? reqObj.targetOwnerId : reqObj.requesterId;
      const nowIso = new Date().toISOString();

      if (parsed.data.action === 'accept' || parsed.data.action === 'accept_counter') {
        const resAccept = acceptSwapRequestAtomic(store, requestId, actorId);
        if (!resAccept.ok) return resAccept;
        saveStore(store);
        return { ok: true as const, request: resAccept.request, transaction: resAccept.transaction };
      }

      if (parsed.data.action === 'reject') {
        if (reqObj.status !== 'pending' && reqObj.status !== 'countered') {
          return { ok: false as const, status: 409, error: `Cannot reject a ${reqObj.status} request.` };
        }
        reqObj.status = 'rejected';
        reqObj.lastActionById = actorId;
        reqObj.updatedAt = nowIso;
        appendSwapMessage(store, {
          requestId,
          senderId: actorId,
          senderName: actorName,
          kind: 'status_update',
          body: `${actorName} declined this swap offer.${parsed.data.note ? ` Note: ${parsed.data.note}` : ''}`,
        });
      } else if (parsed.data.action === 'cancel') {
        if (reqObj.status !== 'pending' && reqObj.status !== 'countered') {
          return { ok: false as const, status: 409, error: `Cannot cancel a ${reqObj.status} request.` };
        }
        reqObj.status = 'cancelled';
        reqObj.lastActionById = actorId;
        reqObj.updatedAt = nowIso;
        appendSwapMessage(store, {
          requestId,
          senderId: actorId,
          senderName: actorName,
          kind: 'status_update',
          body: `${actorName} cancelled the swap request.`,
        });
      } else if (parsed.data.action === 'counter') {
        if (reqObj.status !== 'pending' && reqObj.status !== 'countered') {
          return { ok: false as const, status: 409, error: `Cannot counter a ${reqObj.status} request.` };
        }
        const cashDiffCents = parsed.data.cashDiffCents ?? 0;
        reqObj.status = 'countered';
        reqObj.lastActionById = actorId;
        reqObj.counterOffer = {
          offeredListingId: reqObj.offeredListingId,
          offeredTitle: reqObj.offeredListingTitle,
          offeredImage: reqObj.offeredListingImage,
          offeredBrand: reqObj.offeredListingBrand,
          offeredSize: reqObj.offeredListingSize,
          cashDiffCents,
          note: parsed.data.note,
          proposedById: actorId,
          proposedAt: nowIso,
        };
        reqObj.updatedAt = nowIso;
        appendSwapMessage(store, {
          requestId,
          senderId: actorId,
          senderName: actorName,
          kind: 'counter_offer',
          body: parsed.data.note || `Counter-offer submitted with cash adjustment of $${(cashDiffCents / 100).toFixed(2)}.`,
          cashDiffCents,
        });
      }

      if (!otherUserId.startsWith('seed-')) {
        pushCommunityNotification(store, {
          userId: otherUserId,
          module: 'swap',
          type: `swap_${reqObj.status}`,
          title: `Swap request ${reqObj.status}`,
          message: `${actorName} updated your swap for "${reqObj.targetListingTitle}" to ${reqObj.status}.`,
          entityId: reqObj.id,
        });
      }

      saveStore(store);
      return { ok: true as const, request: reqObj, transaction: null };
    });

    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    broadcastSwapEvent('swap_request_updated', { requestId, status: outcome.request.status });
    res.json({ request: outcome.request, transaction: outcome.transaction });
  });

  // Private swap chat messages (strictly authorized participants or admin)
  app.get('/api/swaps/requests/:id/messages', (req, res) => {
    const session = extractOptionalUser(req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in to view private swap messages.' });
      return;
    }
    const store = loadStore();
    const reqObj = store.swapRequests.find((r) => r.id === req.params.id);
    if (!reqObj) {
      res.status(404).json({ error: 'Swap conversation not found.' });
      return;
    }
    if (!isAuthorizedForRequest(reqObj, session)) {
      res.status(403).json({ error: 'You are not authorized to view this private conversation.' });
      return;
    }
    const messages = store.swapMessages.filter((m) => m.requestId === reqObj.id);
    const transaction = reqObj.transactionId
      ? store.swapTransactions.find((t) => t.id === reqObj.transactionId) ?? null
      : null;
    res.json({ request: reqObj, messages, transaction });
  });

  app.post('/api/swaps/requests/:id/messages', requireUser, rateLimit(40, 60_000), (req: AuthedRequest, res) => {
    const parsed = z.object({ body: z.string().trim().min(1).max(1000) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a message (up to 1,000 characters).' });
      return;
    }
    const store = loadStore();
    const reqObj = store.swapRequests.find((r) => r.id === req.params.id);
    if (!reqObj) {
      res.status(404).json({ error: 'Swap conversation not found.' });
      return;
    }
    if (!isAuthorizedForRequest(reqObj, req.session)) {
      res.status(403).json({ error: 'You are not authorized to post in this private conversation.' });
      return;
    }
    const senderName = resolveDisplayName(store, req.session!.sub, req.session!.email);
    const message = appendSwapMessage(store, {
      requestId: reqObj.id,
      senderId: req.session!.sub,
      senderName,
      kind: 'text',
      body: parsed.data.body,
    });
    const otherUserId =
      req.session!.sub === reqObj.requesterId ? reqObj.targetOwnerId : reqObj.requesterId;
    if (!otherUserId.startsWith('seed-')) {
      pushCommunityNotification(store, {
        userId: otherUserId,
        module: 'swap',
        type: 'swap_message',
        title: `New message from ${senderName}`,
        message: parsed.data.body.slice(0, 100),
        entityId: reqObj.id,
      });
    }
    saveStore(store);
    broadcastSwapEvent('swap_message', { requestId: reqObj.id, message });
    res.status(201).json({ message });
  });

  // Transaction details & multi-stage updates (dual-party confirmation required!)
  app.get('/api/swaps/transactions/:id', (req, res) => {
    const session = extractOptionalUser(req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in to access swap transactions.' });
      return;
    }
    const store = loadStore();
    const tx = store.swapTransactions.find((t) => t.id === req.params.id);
    if (!tx) {
      res.status(404).json({ error: 'Swap transaction not found.' });
      return;
    }
    if (session.role !== 'admin' && tx.userAId !== session.sub && tx.userBId !== session.sub) {
      res.status(403).json({ error: 'Not authorized to view this swap transaction.' });
      return;
    }
    const reviews = store.swapReviews.filter((r) => r.transactionId === tx.id);
    res.json({ transaction: tx, reviews });
  });

  app.patch('/api/swaps/transactions/:id', requireUser, (req: AuthedRequest, res) => {
    const parsed = z
      .object({
        action: z.enum(['submit_shipping', 'mark_dispatched', 'confirm_delivery', 'confirm_receipt', 'dispute']),
        carrier: z.string().trim().min(2).max(60).optional(),
        trackingNumber: z.string().trim().min(3).max(80).optional(),
        reason: z.string().trim().min(6).max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid transaction update.' });
      return;
    }
    const store = loadStore();
    const tx = store.swapTransactions.find((t) => t.id === req.params.id);
    if (!tx) {
      res.status(404).json({ error: 'Swap transaction not found.' });
      return;
    }
    const uid = req.session!.sub;
    const isA = tx.userAId === uid;
    const isB = tx.userBId === uid;
    if (!isA && !isB) {
      res.status(403).json({ error: 'Only swap participants can update this transaction.' });
      return;
    }
    if (tx.stage === 'completed') {
      res.status(409).json({ error: 'This swap transaction is already completed.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const actorName = isA ? tx.userAName : tx.userBName;

    if (parsed.data.action === 'submit_shipping') {
      if (!parsed.data.carrier || !parsed.data.trackingNumber) {
        res.status(400).json({ error: 'Enter both shipping carrier and tracking number.' });
        return;
      }
      const info = {
        carrier: parsed.data.carrier,
        trackingNumber: parsed.data.trackingNumber,
        submittedAt: nowIso,
      };
      if (isA) tx.shippingA = info;
      else tx.shippingB = info;
    } else if (parsed.data.action === 'mark_dispatched') {
      if (isA) tx.dispatchedA = true;
      else tx.dispatchedB = true;
    } else if (parsed.data.action === 'confirm_delivery') {
      if (isA) tx.deliveredA = true;
      else tx.deliveredB = true;
    } else if (parsed.data.action === 'confirm_receipt') {
      if (isA) tx.confirmedReceiptA = true;
      else tx.confirmedReceiptB = true;
    } else if (parsed.data.action === 'dispute') {
      if (!parsed.data.reason) {
        res.status(400).json({ error: 'Describe the issue to open a dispute.' });
        return;
      }
      tx.stage = 'disputed';
      tx.disputeReason = parsed.data.reason;
      tx.disputeReportedById = uid;
      const reqObj = store.swapRequests.find((r) => r.id === tx.requestId);
      if (reqObj) reqObj.status = 'disputed';
    }

    if (tx.stage !== 'disputed') {
      tx.stage = computeSwapTransactionStage(tx);
    }
    tx.updatedAt = nowIso;

    if (tx.stage === 'completed') {
      tx.completedAt = nowIso;
      const reqObj = store.swapRequests.find((r) => r.id === tx.requestId);
      if (reqObj) {
        reqObj.status = 'completed';
        reqObj.updatedAt = nowIso;
      }
      const lA = store.swapListings.find((l) => l.id === tx.listingAId);
      const lB = store.swapListings.find((l) => l.id === tx.listingBId);
      if (lA) {
        lA.status = 'swapped';
        lA.updatedAt = nowIso;
      }
      if (lB) {
        lB.status = 'swapped';
        lB.updatedAt = nowIso;
      }
    }

    appendSwapMessage(store, {
      requestId: tx.requestId,
      senderId: uid,
      senderName: actorName,
      kind: 'status_update',
      body:
        parsed.data.action === 'dispute'
          ? `Dispute opened by ${actorName}: ${parsed.data.reason}`
          : tx.stage === 'completed'
            ? 'Both members confirmed receipt! Swap completed. You can now leave verified ratings.'
            : `${actorName} updated swap stage (${parsed.data.action.replace(/_/g, ' ')}).`,
    });

    const otherId = isA ? tx.userBId : tx.userAId;
    if (!otherId.startsWith('seed-')) {
      pushCommunityNotification(store, {
        userId: otherId,
        module: 'swap',
        type: `tx_${tx.stage}`,
        title: tx.stage === 'completed' ? 'Swap completed!' : 'Swap progress updated',
        message: `${actorName} updated "${tx.listingATitle}" ↔ "${tx.listingBTitle}" (${tx.stage.replace(/_/g, ' ')}).`,
        entityId: tx.requestId,
      });
    }

    saveStore(store);
    broadcastSwapEvent('swap_transaction_updated', { transactionId: tx.id, stage: tx.stage });
    res.json({ transaction: tx });
  });

  // Verified review after completed swap only (duplicate prevented)
  app.post('/api/swaps/transactions/:id/review', requireUser, (req: AuthedRequest, res) => {
    const parsed = z
      .object({
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().min(6).max(600),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a star rating (1–5) and a short review.' });
      return;
    }
    const store = loadStore();
    const tx = store.swapTransactions.find((t) => t.id === req.params.id);
    if (!tx) {
      res.status(404).json({ error: 'Swap transaction not found.' });
      return;
    }
    if (tx.stage !== 'completed') {
      res.status(400).json({ error: 'Reviews can only be submitted after both parties complete the swap.' });
      return;
    }
    const uid = req.session!.sub;
    const isA = tx.userAId === uid;
    const isB = tx.userBId === uid;
    if (!isA && !isB) {
      res.status(403).json({ error: 'Only participants of this swap may leave a review.' });
      return;
    }
    const duplicate = store.swapReviews.some(
      (r) => r.transactionId === tx.id && r.reviewerId === uid,
    );
    if (duplicate) {
      res.status(409).json({ error: 'You have already reviewed this completed swap.' });
      return;
    }
    const review: SwapReview = {
      id: `srev-${crypto.randomUUID().slice(0, 10)}`,
      transactionId: tx.id,
      reviewerId: uid,
      reviewerName: isA ? tx.userAName : tx.userBName,
      revieweeId: isA ? tx.userBId : tx.userAId,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
      verifiedSwap: true,
      createdAt: new Date().toISOString(),
    };
    store.swapReviews.unshift(review);
    saveStore(store);
    res.status(201).json({ review });
  });

  // User Dashboard: My Listings, Requests, Transactions, Reviews
  app.get('/api/account/swaps', requireUser, (req: AuthedRequest, res) => {
    const store = loadStore();
    const uid = req.session!.sub;
    const myListings = store.swapListings.filter((l) => l.ownerId === uid && l.status !== 'removed');
    const incomingRequests = store.swapRequests.filter((r) => r.targetOwnerId === uid);
    const outgoingRequests = store.swapRequests.filter((r) => r.requesterId === uid);
    const myTransactions = store.swapTransactions.filter((t) => t.userAId === uid || t.userBId === uid);
    const reviewsReceived = store.swapReviews.filter((r) => r.revieweeId === uid);
    const reviewsGiven = store.swapReviews.filter((r) => r.reviewerId === uid);
    const summary = computeSwapOwnerSummary(
      uid,
      resolveDisplayName(store, uid, req.session!.email),
      store.swapReviews,
      store.swapTransactions,
    );
    res.json({
      myListings,
      incomingRequests,
      outgoingRequests,
      myTransactions,
      reviewsReceived,
      reviewsGiven,
      summary,
    });
  });

  // ------------------------------------------------------------------
  // Admin Swap Zone Moderation Routes
  // ------------------------------------------------------------------
  app.get('/api/admin/swaps', requireAdmin, (_req, res) => {
    const store = loadStore();
    res.json({
      listings: store.swapListings,
      requests: store.swapRequests,
      transactions: store.swapTransactions,
      reviews: store.swapReviews,
      reports: store.communityReports.filter((r) => r.module === 'swap'),
    });
  });

  app.patch('/api/admin/swaps/:id', requireAdmin, (req, res) => {
    const parsed = z
      .object({
        status: z.enum(['available', 'rejected', 'removed']),
        rejectionReason: z.string().trim().max(300).optional(),
        featured: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid swap listing moderation update.' });
      return;
    }
    const store = loadStore();
    const listing = store.swapListings.find((l) => l.id === req.params.id);
    if (!listing) {
      res.status(404).json({ error: 'Swap listing not found.' });
      return;
    }
    listing.status = parsed.data.status;
    listing.rejectionReason = parsed.data.status === 'rejected' ? parsed.data.rejectionReason : undefined;
    if (parsed.data.featured !== undefined) listing.featured = parsed.data.featured;
    listing.updatedAt = new Date().toISOString();
    addAuditLog(store, 'admin@vastra', 'Swap Listing Moderated', 'swap_listing', listing.id, `Status: ${listing.status}`);
    saveStore(store);
    res.json({ listing });
  });

  app.patch('/api/admin/swaps/transactions/:id/resolve', requireAdmin, (req, res) => {
    const parsed = z
      .object({
        resolution: z.enum(['complete_swap', 'cancel_and_release']),
        note: z.string().trim().max(400).optional().default('Resolved by administrator.'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid dispute resolution action.' });
      return;
    }
    const store = loadStore();
    const tx = store.swapTransactions.find((t) => t.id === req.params.id);
    if (!tx) {
      res.status(404).json({ error: 'Swap transaction not found.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const reqObj = store.swapRequests.find((r) => r.id === tx.requestId);
    const lA = store.swapListings.find((l) => l.id === tx.listingAId);
    const lB = store.swapListings.find((l) => l.id === tx.listingBId);

    if (parsed.data.resolution === 'complete_swap') {
      tx.stage = 'completed';
      tx.confirmedReceiptA = true;
      tx.confirmedReceiptB = true;
      tx.completedAt = nowIso;
      if (reqObj) reqObj.status = 'completed';
      if (lA) lA.status = 'swapped';
      if (lB) lB.status = 'swapped';
    } else {
      tx.stage = 'disputed';
      tx.disputeReason = parsed.data.note;
      if (reqObj) reqObj.status = 'cancelled';
      if (lA && lA.status === 'reserved') {
        lA.status = 'available';
        lA.activeSwapRequestId = null;
      }
      if (lB && lB.status === 'reserved') {
        lB.status = 'available';
        lB.activeSwapRequestId = null;
      }
    }
    tx.updatedAt = nowIso;
    appendSwapMessage(store, {
      requestId: tx.requestId,
      senderId: 'admin',
      senderName: 'VASTRA Moderation',
      kind: 'status_update',
      body: `Dispute resolution (${parsed.data.resolution.replace(/_/g, ' ')}): ${parsed.data.note}`,
    });
    addAuditLog(store, 'admin@vastra', 'Swap Dispute Resolved', 'swap_transaction', tx.id, parsed.data.resolution);
    saveStore(store);
    res.json({ transaction: tx });
  });
}
