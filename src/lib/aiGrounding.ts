import type { Product, ProductVariant } from '../types';

export const MAX_AI_PHOTO_BYTES = 4 * 1024 * 1024;
export const ALLOWED_AI_PHOTO_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;

export interface AiRecommendationCandidate {
  productId: string;
  variantId?: string | null;
  reason: string;
}

export interface GroundedProductRecommendation {
  productId: string;
  slug: string;
  sku: string;
  name: string;
  category: string;
  collection: string;
  priceCents: number;
  image: string;
  objectPosition?: string;
  variantId: string;
  colorName: string;
  colorHex: string;
  size: string;
  stock: number;
  reason: string;
}

export interface VisualSearchMatchCandidate {
  productId: string;
  similarityNote: string;
  matchScore: number;
}

export interface GroundedVisualMatch {
  productId: string;
  slug: string;
  sku: string;
  name: string;
  category: string;
  collection: string;
  priceCents: number;
  image: string;
  objectPosition?: string;
  variantId: string;
  colorName: string;
  colorHex: string;
  size: string;
  stock: number;
  similarityNote: string;
  matchScore: number;
}

export interface VisualSearchDetected {
  clothingType: string;
  colorName: string;
  colorHex: string;
  styleNotes: string;
}

export interface VisualSearchResponse {
  detected: VisualSearchDetected;
  matches: GroundedVisualMatch[];
  remainingQuota: number;
  dailyLimit: number;
  cached?: boolean;
}

export interface WardrobeTagData {
  clothingType: string;
  colorName: string;
  colorHex: string;
  pattern: string;
  season: string;
  materialHint: string;
  styleNotes: string;
}

export interface WardrobeTagResponse {
  itemId: string;
  tags: WardrobeTagData;
  userCorrected: boolean;
  remainingQuota: number;
  dailyLimit: number;
  cached?: boolean;
}

export interface WardrobeEntry {
  id: string;
  previewUrl: string;
  fileName: string;
  detectedType: string;
  detectedColorName: string;
  clothingType: string;
  colorName: string;
  colorHex: string;
  pattern: string;
  season: string;
  materialHint: string;
  styleNotes: string;
  userCorrected: boolean;
  cached?: boolean;
  createdAt: string;
}

export interface ReviewSummaryResponse {
  hasReviews: boolean;
  reviewCount: number;
  averageRating: number | null;
  overview: string;
  fitPoints: string[];
  fabricPoints: string[];
  qualityPoints: string[];
  remainingQuota?: number;
  dailyLimit?: number;
  cached?: boolean;
}

export interface ProductDescriptionDraft {
  draftOnly: boolean;
  approved: boolean;
  description: string;
  fitNote: string;
  suggestedTags: string[];
  remainingQuota?: number;
  dailyLimit?: number;
  cached?: boolean;
}

export interface AssistantExtractedCriteria {
  occasion: string | null;
  maxBudgetUsd: number | null;
  size: string | null;
  color: string | null;
}

export interface CatalogChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  referencedProductIds?: string[];
  followUpSuggestions?: string[];
  createdAt: string;
}

export interface CatalogChatResponse {
  reply: string;
  referencedProductIds: string[];
  followUpSuggestions: string[];
  remainingQuota: number;
  dailyLimit: number;
}

export interface GroundedChatProductCard {
  product: Product;
  productId: string;
  name: string;
  category: string;
  collection: string;
  priceCents: number;
  image: string;
  objectPosition?: string;
  inStock: boolean;
  inStockColors: string[];
}

export function sanitizeGuestSessionId(raw?: string | null): string {
  return (raw ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function normalizeColorHex(raw?: string | null, fallback = '#2C2B29'): string {
  const value = (raw ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : fallback;
}

export function validateAiPhotoInput(file: { type: string; size: number }): { ok: true } | { ok: false; error: string } {
  const mime = (file.type || '').trim().toLowerCase();
  if (!ALLOWED_AI_PHOTO_MIME.includes(mime as (typeof ALLOWED_AI_PHOTO_MIME)[number])) {
    return {
      ok: false,
      error: 'Please upload a JPEG, PNG, or WebP garment photo.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: 'This photo file appears empty. Please choose another image.',
    };
  }
  if (file.size > MAX_AI_PHOTO_BYTES) {
    return {
      ok: false,
      error: 'Photo must be 4 MB or smaller.',
    };
  }
  return { ok: true };
}

export function pickBestInStockVariant(
  variants: ProductVariant[],
  preferredVariantId?: string | null,
  preferredSize?: string | null,
  preferredColor?: string | null,
): ProductVariant | null {
  const inStock = variants.filter((v) => v.stock > 0);
  if (inStock.length === 0) return null;

  const sizeNorm = preferredSize?.trim().toLowerCase();
  const colorNorm = preferredColor?.trim().toLowerCase();

  if (preferredVariantId) {
    const exactId = inStock.find((v) => v.id === preferredVariantId);
    if (exactId) {
      const matchesSize = !sizeNorm || exactId.size.toLowerCase() === sizeNorm;
      const matchesColor = !colorNorm || exactId.colorName.toLowerCase().includes(colorNorm);
      if (matchesSize && matchesColor) return exactId;
    }
  }

  if (sizeNorm && colorNorm) {
    const both = inStock.find(
      (v) => v.size.toLowerCase() === sizeNorm && v.colorName.toLowerCase().includes(colorNorm),
    );
    if (both) return both;
  }

  if (sizeNorm) {
    const bySize = inStock.find((v) => v.size.toLowerCase() === sizeNorm);
    if (bySize) return bySize;
  }

  if (colorNorm) {
    const byColor = inStock.find((v) => v.colorName.toLowerCase().includes(colorNorm));
    if (byColor) return byColor;
  }

  return inStock[0];
}

export function groundShoppingRecommendations(
  candidates: AiRecommendationCandidate[],
  catalog: Product[],
  criteria: Partial<AssistantExtractedCriteria> = {},
  maxItems = 4,
): GroundedProductRecommendation[] {
  const byId = new Map<string, Product>();
  for (const product of catalog) {
    if (product.active) byId.set(product.id, product);
  }

  const maxBudgetCents =
    typeof criteria.maxBudgetUsd === 'number' && criteria.maxBudgetUsd > 0
      ? Math.round(criteria.maxBudgetUsd * 100)
      : null;

  const seenProducts = new Set<string>();
  const grounded: GroundedProductRecommendation[] = [];

  for (const candidate of candidates) {
    if (grounded.length >= maxItems) break;
    if (!candidate?.productId || seenProducts.has(candidate.productId)) continue;
    const product = byId.get(candidate.productId);
    if (!product) continue;
    if (maxBudgetCents !== null && product.priceCents > maxBudgetCents) continue;

    const variant = pickBestInStockVariant(product.variants, candidate.variantId, criteria.size, criteria.color);
    if (!variant) continue;

    if (criteria.size?.trim()) {
      const requestedSize = criteria.size.trim().toLowerCase();
      const hasRequestedSizeInStock = product.variants.some(
        (v) => v.stock > 0 && v.size.toLowerCase() === requestedSize,
      );
      if (!hasRequestedSizeInStock) continue;
    }

    seenProducts.add(product.id);
    grounded.push({
      productId: product.id,
      slug: product.slug,
      sku: product.sku,
      name: product.name,
      category: product.category,
      collection: product.collection,
      priceCents: product.priceCents,
      image: product.images[0] || '',
      objectPosition: product.objectPosition,
      variantId: variant.id,
      colorName: variant.colorName,
      colorHex: variant.colorHex,
      size: variant.size,
      stock: variant.stock,
      reason: (candidate.reason || '').trim().slice(0, 220) || 'Currently in stock and suited to your request.',
    });
  }

  return grounded;
}

export function groundVisualSearchMatches(
  candidates: VisualSearchMatchCandidate[],
  catalog: Product[],
  maxItems = 4,
): GroundedVisualMatch[] {
  const byId = new Map<string, Product>();
  for (const product of catalog) {
    if (product.active) byId.set(product.id, product);
  }

  const seen = new Set<string>();
  const verified: GroundedVisualMatch[] = [];

  for (const candidate of candidates) {
    if (verified.length >= maxItems) break;
    if (!candidate?.productId || seen.has(candidate.productId)) continue;
    const product = byId.get(candidate.productId);
    if (!product) continue;

    const variant = pickBestInStockVariant(product.variants);
    if (!variant) continue;

    seen.add(product.id);
    verified.push({
      productId: product.id,
      slug: product.slug,
      sku: product.sku,
      name: product.name,
      category: product.category,
      collection: product.collection,
      priceCents: product.priceCents,
      image: product.images[0] || '',
      objectPosition: product.objectPosition,
      variantId: variant.id,
      colorName: variant.colorName,
      colorHex: variant.colorHex,
      size: variant.size,
      stock: variant.stock,
      similarityNote: (candidate.similarityNote || '').trim().slice(0, 180) || 'Similar silhouette and tone.',
      matchScore: Math.min(100, Math.max(0, Math.round(Number(candidate.matchScore) || 0))),
    });
  }

  return verified;
}

export function normalizeWardrobeCorrection(input: {
  clothingType: string;
  colorName: string;
  colorHex?: string;
  pattern?: string;
  season?: string;
  styleNotes?: string;
}): { ok: true; value: Omit<WardrobeTagData, 'materialHint'> } | { ok: false; error: string } {
  const clothingType = input.clothingType.trim().slice(0, 60);
  const colorName = input.colorName.trim().slice(0, 40);
  if (clothingType.length < 2) {
    return { ok: false, error: 'Please enter a clothing type (at least 2 characters).' };
  }
  if (colorName.length < 2) {
    return { ok: false, error: 'Please enter a color name (at least 2 characters).' };
  }
  return {
    ok: true,
    value: {
      clothingType,
      colorName,
      colorHex: normalizeColorHex(input.colorHex),
      pattern: (input.pattern ?? 'Solid').trim().slice(0, 40) || 'Solid',
      season: (input.season ?? 'All-season').trim().slice(0, 40) || 'All-season',
      styleNotes: (input.styleNotes ?? '').trim().slice(0, 220),
    },
  };
}

export function sanitizeReviewSummary(
  raw: Partial<ReviewSummaryResponse>,
  actualReviewCount: number,
  actualAverageRating: number | null,
): ReviewSummaryResponse {
  if (actualReviewCount <= 0) {
    return {
      hasReviews: false,
      reviewCount: 0,
      averageRating: null,
      overview: 'No published reviews yet to summarize.',
      fitPoints: [],
      fabricPoints: [],
      qualityPoints: [],
      cached: false,
    };
  }
  const cleanPoints = (list?: string[]) =>
    Array.isArray(list) ? list.map((s) => String(s).trim().slice(0, 140)).filter(Boolean).slice(0, 3) : [];

  return {
    hasReviews: true,
    reviewCount: actualReviewCount,
    averageRating: actualAverageRating,
    overview: (raw.overview ?? '').trim().slice(0, 240),
    fitPoints: cleanPoints(raw.fitPoints),
    fabricPoints: cleanPoints(raw.fabricPoints),
    qualityPoints: cleanPoints(raw.qualityPoints),
    remainingQuota: raw.remainingQuota,
    dailyLimit: raw.dailyLimit,
    cached: Boolean(raw.cached),
  };
}

export function resolveEdgeFunctionUrl(supabaseUrl: string, functionName: string): string {
  const trimmed = supabaseUrl.trim();
  let cleanBase = trimmed.replace(/\/+$/, '').replace(/\/(rest|functions)\/v\d+$/i, '');
  try {
    cleanBase = new URL(trimmed).origin;
  } catch {
    // Keep sanitized fallback for relative or malformed inputs
  }
  const cleanFn = functionName.trim().replace(/^\/+/, '');
  return `${cleanBase}/functions/v1/${cleanFn}`;
}

export function groundChatProductCards(
  referencedProductIds: string[] | undefined,
  catalog: Product[],
  maxItems = 4,
): GroundedChatProductCard[] {
  if (!Array.isArray(referencedProductIds) || referencedProductIds.length === 0) return [];
  const byId = new Map<string, Product>();
  for (const product of catalog) {
    if (product.active) byId.set(product.id, product);
  }

  const seen = new Set<string>();
  const cards: GroundedChatProductCard[] = [];
  for (const rawId of referencedProductIds) {
    if (cards.length >= maxItems) break;
    const id = typeof rawId === 'string' ? rawId.trim() : '';
    if (!id || seen.has(id)) continue;
    const product = byId.get(id);
    if (!product) continue;
    seen.add(id);
    const inStockVariants = product.variants.filter((v) => v.stock > 0);
    cards.push({
      product,
      productId: product.id,
      name: product.name,
      category: product.category,
      collection: product.collection,
      priceCents: product.priceCents,
      image: product.images[0] || '',
      objectPosition: product.objectPosition,
      inStock: inStockVariants.length > 0,
      inStockColors: Array.from(new Set(inStockVariants.map((v) => v.colorName))),
    });
  }
  return cards;
}

export function formatFriendlyAiError(status: number | undefined, serverMessage?: string): string {
  if (status === 429) {
    return serverMessage || 'Daily AI request limit reached. Please try again tomorrow.';
  }
  if (status === 404) {
    return 'This VASTRA AI service is not deployed right now. Please try again shortly.';
  }
  if (status === 401 || status === 403) {
    return serverMessage || 'Unable to verify access. Please sign in and try again.';
  }
  if (status === 503) {
    return serverMessage || 'AI service is temporarily unavailable. Please try again shortly.';
  }
  if (serverMessage && serverMessage.trim().length > 0) {
    return serverMessage.trim();
  }
  return 'Could not reach the VASTRA AI service right now. Please try again shortly.';
}
