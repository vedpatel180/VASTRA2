import fs from 'node:fs';
import path from 'node:path';
import type {
  Address,
  AuctionBidRecord,
  AuctionListing,
  AuctionNotification,
  AuctionReport,
  AuditLog,
  BattleEntry,
  BattleResultRecord,
  BattleVoteRecord,
  CartItem,
  CommunityNotification,
  CommunityReport,
  Coupon,
  FashionBattle,
  Order,
  Product,
  ReturnRequest,
  Review,
  SupportRequest,
  SwapListing,
  SwapMessage,
  SwapRequest,
  SwapReview,
  SwapTransaction,
  UserProfile,
  UserReward,
  UserRole,
} from '../src/types.ts';
import { createSeedAuctions } from './auction-seed.ts';
import { createSeedCommunityData } from './fashion-community-seed.ts';
import {
  SEED_COUPONS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  SEED_SUPPORT,
} from './seed.ts';

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  phone: string;
  role: UserRole;
  emailVerified: boolean;
  notificationOrders: boolean;
  notificationPromos: boolean;
  addresses: Address[];
  wishlist: string[];
  cart: CartItem[];
  suspended?: boolean;
  suspensionReason?: string;
  createdAt: string;
}

export interface BackInStockEntry {
  id: string;
  productId: string;
  variantId: string;
  email: string;
  createdAt: string;
}

export interface StoreData {
  products: Product[];
  coupons: Coupon[];
  users: StoredUser[];
  orders: Order[];
  reviews: Review[];
  returns: ReturnRequest[];
  supportRequests: SupportRequest[];
  backInStock: BackInStockEntry[];
  newsletter: Array<{ email: string; consentAt: string }>;
  auditLogs: AuditLog[];
  adminCredentialHash: string | null;
  orderCounter: number;
  auctions: AuctionListing[];
  auctionBids: AuctionBidRecord[];
  auctionNotifications: AuctionNotification[];
  auctionReports: AuctionReport[];
  battles: FashionBattle[];
  battleEntries: BattleEntry[];
  battleVotes: BattleVoteRecord[];
  battleResults: BattleResultRecord[];
  userRewards: UserReward[];
  swapListings: SwapListing[];
  swapRequests: SwapRequest[];
  swapMessages: SwapMessage[];
  swapTransactions: SwapTransaction[];
  swapReviews: SwapReview[];
  communityNotifications: CommunityNotification[];
  communityReports: CommunityReport[];
}

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'vastra-data')
  : path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'vastra-store.json');

function migrateImageUrl(url: string): string {
  return url.startsWith('/src/assets/images/')
    ? url.replace('/src/assets/images/', '/images/')
    : url;
}

function createInitialStore(): StoreData {
  return {
    products: structuredClone(SEED_PRODUCTS),
    coupons: structuredClone(SEED_COUPONS),
    users: [],
    orders: structuredClone(SEED_ORDERS),
    reviews: structuredClone(SEED_REVIEWS),
    returns: [],
    supportRequests: structuredClone(SEED_SUPPORT),
    backInStock: [],
    newsletter: [],
    auditLogs: [
      {
        id: 'log-init',
        actorEmail: 'system@vastra',
        action: 'Catalog Initialized',
        entityType: 'catalog',
        entityId: 'vastra-aw26',
        details: 'Loaded 19 curated garments, 3 active coupons, and initial order history.',
        createdAt: new Date().toISOString(),
      },
    ],
    adminCredentialHash: null,
    orderCounter: 1044,
    ...(() => {
      const seeded = createSeedAuctions();
      return {
        auctions: seeded.auctions,
        auctionBids: seeded.bids,
        auctionNotifications: [],
        auctionReports: [],
      };
    })(),
    ...(() => {
      const community = createSeedCommunityData();
      return {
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
    })(),
  };
}

let memoryStore: StoreData | null = null;

export function loadStore(): StoreData {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as StoreData;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.orders)) {
        let changed = false;
        const seedById = new Map(SEED_PRODUCTS.map((p) => [p.id, p]));
        for (const prod of parsed.products) {
          const nextImages = prod.images.map(migrateImageUrl);
          if (nextImages.some((img, i) => img !== prod.images[i])) {
            prod.images = nextImages;
            changed = true;
          }
          const seed = seedById.get(prod.id);
          if (seed) {
            if (prod.priceCents !== seed.priceCents) {
              prod.priceCents = seed.priceCents;
              changed = true;
            }
            if ((prod.compareAtCents ?? null) !== (seed.compareAtCents ?? null)) {
              prod.compareAtCents = seed.compareAtCents;
              changed = true;
            }
            if (
              prod.images.length !== seed.images.length ||
              prod.images.some((img, idx) => img !== seed.images[idx])
            ) {
              prod.images = [...seed.images];
              changed = true;
            }
            if (seed.objectPosition && prod.objectPosition !== seed.objectPosition) {
              prod.objectPosition = seed.objectPosition;
              changed = true;
            }
          }
        }
        const seedCouponsByCode = new Map(SEED_COUPONS.map((c) => [c.code, c]));
        for (const coupon of parsed.coupons || []) {
          const seedCoupon = seedCouponsByCode.get(coupon.code);
          if (seedCoupon) {
            if (
              coupon.minOrderCents !== seedCoupon.minOrderCents ||
              coupon.discountValue !== seedCoupon.discountValue ||
              coupon.description !== seedCoupon.description ||
              (coupon.maxDiscountCents ?? null) !== (seedCoupon.maxDiscountCents ?? null)
            ) {
              coupon.minOrderCents = seedCoupon.minOrderCents;
              coupon.discountValue = seedCoupon.discountValue;
              coupon.description = seedCoupon.description;
              coupon.maxDiscountCents = seedCoupon.maxDiscountCents;
              changed = true;
            }
          }
        }
        const existingCouponCodes = new Set((parsed.coupons || []).map((c) => c.code));
        for (const seedCoupon of SEED_COUPONS) {
          if (!existingCouponCodes.has(seedCoupon.code)) {
            parsed.coupons.push(structuredClone(seedCoupon));
            changed = true;
          }
        }
        for (const ord of parsed.orders) {
          for (const item of ord.items) {
            const nextImg = migrateImageUrl(item.image);
            if (nextImg !== item.image) {
              item.image = nextImg;
              changed = true;
            }
            const seedProd = seedById.get(item.productId);
            if (seedProd && seedProd.images[0] && item.image !== seedProd.images[0]) {
              item.image = seedProd.images[0];
              item.objectPosition = seedProd.objectPosition;
              changed = true;
            }
          }
        }
        const existingIds = new Set(parsed.products.map((p) => p.id));
        for (const seedProduct of SEED_PRODUCTS) {
          if (!existingIds.has(seedProduct.id)) {
            parsed.products.push(structuredClone(seedProduct));
            changed = true;
          }
        }
        if (!Array.isArray(parsed.auctions) || parsed.auctions.length === 0) {
          const seeded = createSeedAuctions();
          parsed.auctions = seeded.auctions;
          parsed.auctionBids = seeded.bids;
          changed = true;
        }
        if (!Array.isArray(parsed.auctionBids)) {
          parsed.auctionBids = [];
          changed = true;
        }
        if (!Array.isArray(parsed.auctionNotifications)) {
          parsed.auctionNotifications = [];
          changed = true;
        }
        if (!Array.isArray(parsed.auctionReports)) {
          parsed.auctionReports = [];
          changed = true;
        }
        if (!Array.isArray(parsed.battles) || parsed.battles.length === 0) {
          const community = createSeedCommunityData();
          parsed.battles = community.battles;
          parsed.battleEntries = community.battleEntries;
          parsed.battleResults = community.battleResults;
          parsed.userRewards = community.userRewards;
          changed = true;
        }
        if (!Array.isArray(parsed.battleEntries)) {
          parsed.battleEntries = [];
          changed = true;
        }
        if (!Array.isArray(parsed.battleVotes)) {
          parsed.battleVotes = [];
          changed = true;
        }
        if (!Array.isArray(parsed.battleResults)) {
          parsed.battleResults = [];
          changed = true;
        }
        if (!Array.isArray(parsed.userRewards)) {
          parsed.userRewards = [];
          changed = true;
        }
        if (!Array.isArray(parsed.swapListings) || parsed.swapListings.length === 0) {
          const community = createSeedCommunityData();
          parsed.swapListings = community.swapListings;
          parsed.swapTransactions = community.swapTransactions;
          parsed.swapReviews = community.swapReviews;
          changed = true;
        }
        if (!Array.isArray(parsed.swapRequests)) {
          parsed.swapRequests = [];
          changed = true;
        }
        if (!Array.isArray(parsed.swapMessages)) {
          parsed.swapMessages = [];
          changed = true;
        }
        if (!Array.isArray(parsed.swapTransactions)) {
          parsed.swapTransactions = [];
          changed = true;
        }
        if (!Array.isArray(parsed.swapReviews)) {
          parsed.swapReviews = [];
          changed = true;
        }
        if (!Array.isArray(parsed.communityNotifications)) {
          parsed.communityNotifications = [];
          changed = true;
        }
        if (!Array.isArray(parsed.communityReports)) {
          parsed.communityReports = [];
          changed = true;
        }
        memoryStore = parsed;
        if (changed) saveStore(memoryStore);
        return memoryStore;
      }
    }
  } catch (err) {
    console.error('Failed to read local store, re-initializing:', err);
  }
  memoryStore = createInitialStore();
  saveStore(memoryStore);
  return memoryStore;
}

export function saveStore(data: StoreData): void {
  memoryStore = data;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist local store:', err);
  }
}

export function toPublicProfile(user: StoredUser): UserProfile {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role,
    emailVerified: user.emailVerified,
    notificationOrders: user.notificationOrders,
    notificationPromos: user.notificationPromos,
    addresses: user.addresses,
    wishlist: user.wishlist,
    suspended: Boolean(user.suspended),
    suspensionReason: user.suspensionReason,
    createdAt: user.createdAt,
  };
}

export function addAuditLog(
  store: StoreData,
  actorEmail: string,
  action: string,
  entityType: string,
  entityId: string,
  details: string,
): void {
  store.auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    actorEmail,
    action,
    entityType,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  });
  if (store.auditLogs.length > 200) {
    store.auditLogs.length = 200;
  }
}
