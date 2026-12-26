import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import type { Product, Review } from '../src/types.ts';

export type AiFeatureKey =
  | 'visual_search'
  | 'wardrobe_tag'
  | 'review_summary'
  | 'product_copy'
  | 'catalog_chat';

export const AI_DAILY_LIMITS: Record<AiFeatureKey, number> = {
  visual_search: 20,
  wardrobe_tag: 20,
  review_summary: 30,
  product_copy: 40,
  catalog_chat: 40,
};

export const AI_ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const AI_MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const AI_MODEL = 'gemini-3.5-flash-lite';

export class AiBackendError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface QuotaBucket {
  count: number;
  resetDay: string;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const quotaStore = new Map<string, QuotaBucket>();
const cacheStore = new Map<string, CacheEntry<unknown>>();
let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function resetAiStateForTests(): void {
  quotaStore.clear();
  cacheStore.clear();
}

export function sanitizeOwnerKey(raw?: string | null): string {
  const cleaned = (raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 96);
  return cleaned.length >= 4 ? cleaned : 'guest_default';
}

export function consumeAiQuota(
  ownerKey: string,
  feature: AiFeatureKey,
  nowDay = todayUtc(),
): { allowed: boolean; remaining: number; limit: number } {
  const limit = AI_DAILY_LIMITS[feature];
  const key = `${feature}:${ownerKey}`;
  const current = quotaStore.get(key);
  if (!current || current.resetDay !== nowDay) {
    quotaStore.set(key, { count: 1, resetDay: nowDay });
    return { allowed: true, remaining: limit - 1, limit };
  }
  if (current.count >= limit) {
    return { allowed: false, remaining: 0, limit };
  }
  current.count += 1;
  return { allowed: true, remaining: limit - current.count, limit };
}

export function readAiCache<T>(key: string, now = Date.now()): T | null {
  const hit = cacheStore.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= now) {
    cacheStore.delete(key);
    return null;
  }
  return hit.value as T;
}

export function writeAiCache<T>(key: string, value: T, ttlMs: number, now = Date.now()): void {
  if (cacheStore.size > 500) {
    for (const [k, v] of cacheStore.entries()) {
      if (v.expiresAt <= now) cacheStore.delete(k);
    }
    if (cacheStore.size > 500) {
      const oldestKey = cacheStore.keys().next().value;
      if (oldestKey) cacheStore.delete(oldestKey);
    }
  }
  cacheStore.set(key, { value, expiresAt: now + ttlMs });
}

export function sha256Hex(parts: string[]): string {
  const hash = crypto.createHash('sha256');
  for (const part of parts) {
    hash.update(part);
    hash.update('\u0000');
  }
  return hash.digest('hex');
}

export function normalizeHexColor(input?: string | null): string {
  const trimmed = (input ?? '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return '#2C2B29';
}

export function validateBase64Photo(
  imageBase64: string,
  mimeType: string,
): { cleanBase64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; byteLength: number } {
  const normalizedMime = mimeType.trim().toLowerCase();
  if (!AI_ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new AiBackendError(400, 'Please upload a JPEG, PNG, or WebP image.');
  }
  const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  if (cleanBase64.length < 32 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    throw new AiBackendError(400, 'The uploaded photo appears invalid. Please choose another image.');
  }
  const byteLength = Buffer.byteLength(cleanBase64, 'base64');
  if (byteLength === 0 || byteLength > AI_MAX_IMAGE_BYTES) {
    throw new AiBackendError(400, 'Image must be smaller than 4 MB.');
  }
  return {
    cleanBase64,
    mimeType: normalizedMime as 'image/jpeg' | 'image/png' | 'image/webp',
    byteLength,
  };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new AiBackendError(
      503,
      'Gemini is not configured yet. Please check your GEMINI_API_KEY in Settings > Secrets.',
      'missing_api_key',
    );
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

function mapGeminiError(err: unknown): AiBackendError {
  if (err instanceof AiBackendError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(msg)) {
    return new AiBackendError(
      503,
      'Gemini rejected the API key. Please check GEMINI_API_KEY in Settings > Secrets.',
      'api_key_invalid',
    );
  }
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(msg)) {
    return new AiBackendError(
      429,
      'Gemini rate limit reached briefly. Please try again in a moment.',
      'upstream_rate_limit',
    );
  }
  if (/timeout|timed out/i.test(msg)) {
    return new AiBackendError(504, 'AI analysis took too long to respond. Please try again.', 'timeout');
  }
  if (/JSON/i.test(msg)) {
    return new AiBackendError(502, 'Received an unexpected AI response format. Please retry.');
  }
  return new AiBackendError(502, 'AI service is temporarily unavailable. Please try again shortly.');
}

async function callGeminiJson<T>(params: {
  systemInstruction: string;
  input:
    | string
    | Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }
      >;
  schema: Record<string, unknown>;
  thinkingLevel?: 'minimal' | 'low';
}): Promise<T> {
  const ai = getGeminiClient();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const requestPromise = ai.interactions.create({
      model: AI_MODEL,
      system_instruction: params.systemInstruction,
      input: params.input,
      store: false,
      generation_config: { thinking_level: params.thinkingLevel ?? 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: params.schema,
      },
    });
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Gemini request timed out')), 22_000);
    });
    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    const rawText = interaction.output_text?.trim() || '{}';
    return JSON.parse(rawText) as T;
  } catch (err) {
    throw mapGeminiError(err);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runVisualSearchAi(params: {
  imageBase64: string;
  mimeType: string;
  consentGranted: boolean;
  ownerKey: string;
  products: Product[];
}) {
  if (!params.consentGranted) {
    throw new AiBackendError(400, 'Please grant photo consent before running visual search.', 'consent_required');
  }
  const photo = validateBase64Photo(params.imageBase64, params.mimeType);

  const inStockProducts = params.products.filter(
    (p) => p.active && p.variants.some((v) => v.stock > 0),
  );
  if (inStockProducts.length === 0) {
    return {
      detected: {
        clothingType: 'Garment',
        colorName: 'Neutral',
        colorHex: '#2C2B29',
        styleNotes: 'No active in-stock catalog items are available right now.',
      },
      matches: [],
      cached: false,
      remainingQuota: AI_DAILY_LIMITS.visual_search,
      dailyLimit: AI_DAILY_LIMITS.visual_search,
    };
  }

  const catalogDigest = inStockProducts.map((p) => {
    const colors = Array.from(new Set(p.variants.filter((v) => v.stock > 0).map((v) => v.colorName)));
    return `${p.id}:${colors.join(',')}`;
  }).join('|');
  const cacheKey = `visual:${sha256Hex([photo.cleanBase64, photo.mimeType, catalogDigest])}`;
  const cached = readAiCache<{
    detected: { clothingType: string; colorName: string; colorHex: string; styleNotes: string };
    matches: Array<{ productId: string; similarityNote: string; matchScore: number }>;
  }>(cacheKey);
  if (cached) {
    const existingQuota = quotaStore.get(`visual_search:${params.ownerKey}`);
    const limit = AI_DAILY_LIMITS.visual_search;
    const used = existingQuota && existingQuota.resetDay === todayUtc() ? existingQuota.count : 0;
    return {
      ...cached,
      cached: true,
      remainingQuota: Math.max(0, limit - used),
      dailyLimit: limit,
    };
  }

  const quota = consumeAiQuota(params.ownerKey, 'visual_search');
  if (!quota.allowed) {
    throw new AiBackendError(
      429,
      'You have reached your daily visual search limit. It resets at midnight UTC.',
      'quota_exceeded',
    );
  }

  const catalogSummary = inStockProducts.slice(0, 60).map((p) => ({
    productId: p.id,
    name: p.name,
    gender: p.gender,
    category: p.category,
    collection: p.collection,
    colorsInStock: Array.from(new Set(p.variants.filter((v) => v.stock > 0).map((v) => v.colorName))),
    fabric: p.fabric,
    tags: p.tags.slice(0, 8),
  }));

  const raw = await callGeminiJson<{
    detected?: { clothingType?: string; colorName?: string; colorHex?: string; styleNotes?: string };
    matches?: Array<{ productId?: string; similarityNote?: string; matchScore?: number }>;
  }>({
    systemInstruction: [
      'You are VASTRA visual search matcher.',
      'Identify the garment or accessory in the user photo and pick up to 4 closest matches strictly from the provided in-stock catalog JSON.',
      'Never invent productId values, prices, stock, or garments not listed in the catalog.',
      'Keep matchScore between 0 and 100 and similarityNote under 20 words.',
    ].join(' '),
    input: [
      { type: 'image', mime_type: photo.mimeType, data: photo.cleanBase64 },
      {
        type: 'text',
        text: `In-stock VASTRA catalog JSON:\n${JSON.stringify(catalogSummary)}`,
      },
    ],
    schema: {
      type: 'object',
      properties: {
        detected: {
          type: 'object',
          properties: {
            clothingType: { type: 'string' },
            colorName: { type: 'string' },
            colorHex: { type: 'string' },
            styleNotes: { type: 'string' },
          },
          required: ['clothingType', 'colorName', 'colorHex', 'styleNotes'],
        },
        matches: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              productId: { type: 'string' },
              similarityNote: { type: 'string' },
              matchScore: { type: 'number' },
            },
            required: ['productId', 'similarityNote', 'matchScore'],
          },
        },
      },
      required: ['detected', 'matches'],
    },
  });

  const validIds = new Set(inStockProducts.map((p) => p.id));
  const seen = new Set<string>();
  const matches = (Array.isArray(raw.matches) ? raw.matches : [])
    .filter((m): m is { productId: string; similarityNote?: string; matchScore?: number } => {
      if (typeof m?.productId !== 'string' || !validIds.has(m.productId) || seen.has(m.productId)) {
        return false;
      }
      seen.add(m.productId);
      return true;
    })
    .slice(0, 4)
    .map((m) => ({
      productId: m.productId,
      similarityNote: (m.similarityNote || 'Similar silhouette and palette.').trim().slice(0, 180),
      matchScore: Math.min(100, Math.max(0, Math.round(Number(m.matchScore) || 0))),
    }));

  const payload = {
    detected: {
      clothingType: (raw.detected?.clothingType || 'Garment').trim().slice(0, 60),
      colorName: (raw.detected?.colorName || 'Neutral').trim().slice(0, 40),
      colorHex: normalizeHexColor(raw.detected?.colorHex),
      styleNotes: (raw.detected?.styleNotes || '').trim().slice(0, 220),
    },
    matches,
  };

  writeAiCache(cacheKey, payload, 5 * 60 * 1000);
  return {
    ...payload,
    cached: false,
    remainingQuota: quota.remaining,
    dailyLimit: quota.limit,
  };
}

export async function runWardrobeTagAi(params: {
  imageBase64: string;
  mimeType: string;
  consentGranted: boolean;
  ownerKey: string;
}) {
  if (!params.consentGranted) {
    throw new AiBackendError(400, 'Please grant photo consent before tagging your wardrobe photo.', 'consent_required');
  }
  const photo = validateBase64Photo(params.imageBase64, params.mimeType);
  const cacheKey = `wardrobe:${sha256Hex([photo.cleanBase64, photo.mimeType])}`;
  const cached = readAiCache<{
    clothingType: string;
    colorName: string;
    colorHex: string;
    pattern: string;
    season: string;
    materialHint: string;
    styleNotes: string;
  }>(cacheKey);
  if (cached) {
    const existingQuota = quotaStore.get(`wardrobe_tag:${params.ownerKey}`);
    const limit = AI_DAILY_LIMITS.wardrobe_tag;
    const used = existingQuota && existingQuota.resetDay === todayUtc() ? existingQuota.count : 0;
    return {
      itemId: `wd_${crypto.randomBytes(8).toString('hex')}`,
      tags: cached,
      userCorrected: false,
      cached: true,
      remainingQuota: Math.max(0, limit - used),
      dailyLimit: limit,
    };
  }

  const quota = consumeAiQuota(params.ownerKey, 'wardrobe_tag');
  if (!quota.allowed) {
    throw new AiBackendError(
      429,
      'You have reached your daily wardrobe tagging limit. It resets at midnight UTC.',
      'quota_exceeded',
    );
  }

  const raw = await callGeminiJson<{
    clothingType?: string;
    colorName?: string;
    colorHex?: string;
    pattern?: string;
    season?: string;
    materialHint?: string;
    styleNotes?: string;
  }>({
    systemInstruction: [
      'You are VASTRA wardrobe auto-tagger.',
      'Examine the uploaded clothing photo and return concise, honest tags.',
      'For materialHint, describe only visible weave/appearance (never claim exact fiber percentages).',
      'For pattern choose one of: Solid, Striped, Checked, Textured, Floral, Minimal Print.',
      'For season choose one of: All-season, Spring, Summer, Autumn, Winter.',
    ].join(' '),
    input: [
      { type: 'image', mime_type: photo.mimeType, data: photo.cleanBase64 },
      { type: 'text', text: 'Detect the clothing type, color, pattern, season, visible weave hint, and concise style notes.' },
    ],
    schema: {
      type: 'object',
      properties: {
        clothingType: { type: 'string' },
        colorName: { type: 'string' },
        colorHex: { type: 'string' },
        pattern: { type: 'string' },
        season: { type: 'string' },
        materialHint: { type: 'string' },
        styleNotes: { type: 'string' },
      },
      required: ['clothingType', 'colorName', 'colorHex', 'pattern', 'season', 'materialHint', 'styleNotes'],
    },
  });

  const tags = {
    clothingType: (raw.clothingType || 'Garment').trim().slice(0, 60),
    colorName: (raw.colorName || 'Neutral').trim().slice(0, 40),
    colorHex: normalizeHexColor(raw.colorHex),
    pattern: (raw.pattern || 'Solid').trim().slice(0, 40),
    season: (raw.season || 'All-season').trim().slice(0, 32),
    materialHint: (raw.materialHint || 'Visible weave').trim().slice(0, 80),
    styleNotes: (raw.styleNotes || '').trim().slice(0, 240),
  };

  writeAiCache(cacheKey, tags, 15 * 60 * 1000);
  return {
    itemId: `wd_${crypto.randomBytes(8).toString('hex')}`,
    tags,
    userCorrected: false,
    cached: false,
    remainingQuota: quota.remaining,
    dailyLimit: quota.limit,
  };
}

export async function runReviewSummaryAi(params: {
  productId: string;
  ownerKey: string;
  reviews: Review[];
}) {
  const approved = params.reviews.filter(
    (r) => r.productId === params.productId && r.status === 'approved',
  );
  if (approved.length === 0) {
    return {
      hasReviews: false,
      reviewCount: 0,
      averageRating: null,
      overview: 'No published reviews yet to summarize. Summaries appear only from real client feedback.',
      fitPoints: [],
      fabricPoints: [],
      qualityPoints: [],
      cached: false,
    };
  }

  const averageRating =
    Math.round((approved.reduce((sum, r) => sum + Number(r.rating || 0), 0) / approved.length) * 10) / 10;

  const reviewsDigest = approved
    .map((r) => `${r.id}:${r.rating}:${r.title}:${r.body}`)
    .sort()
    .join('|');
  const cacheKey = `reviews:${sha256Hex([params.productId, reviewsDigest])}`;
  const cached = readAiCache<{
    overview: string;
    fitPoints: string[];
    fabricPoints: string[];
    qualityPoints: string[];
  }>(cacheKey);
  if (cached) {
    const existingQuota = quotaStore.get(`review_summary:${params.ownerKey}`);
    const limit = AI_DAILY_LIMITS.review_summary;
    const used = existingQuota && existingQuota.resetDay === todayUtc() ? existingQuota.count : 0;
    return {
      hasReviews: true,
      reviewCount: approved.length,
      averageRating,
      ...cached,
      cached: true,
      remainingQuota: Math.max(0, limit - used),
      dailyLimit: limit,
    };
  }

  const quota = consumeAiQuota(params.ownerKey, 'review_summary');
  if (!quota.allowed) {
    throw new AiBackendError(
      429,
      'You have reached your daily review summary limit. It resets at midnight UTC.',
      'quota_exceeded',
    );
  }

  const raw = await callGeminiJson<{
    overview?: string;
    fitPoints?: string[];
    fabricPoints?: string[];
    qualityPoints?: string[];
  }>({
    systemInstruction: [
      'You summarize published e-commerce customer reviews strictly from the provided text.',
      'Rules:',
      '1. Never invent complaints, praises, fabric claims, sizing details, or ratings not present in the reviews.',
      '2. Return concise bullet points (max 3 per category, each under 18 words).',
      '3. If reviewers did not mention fit, return an empty fitPoints array. Same for fabricPoints and qualityPoints.',
    ].join(' '),
    input: JSON.stringify(
      approved.map((r) => ({
        rating: r.rating,
        title: r.title,
        body: r.body,
      })),
    ),
    schema: {
      type: 'object',
      properties: {
        overview: { type: 'string' },
        fitPoints: { type: 'array', items: { type: 'string' } },
        fabricPoints: { type: 'array', items: { type: 'string' } },
        qualityPoints: { type: 'array', items: { type: 'string' } },
      },
      required: ['overview', 'fitPoints', 'fabricPoints', 'qualityPoints'],
    },
  });

  const cleanList = (arr?: string[]) =>
    (Array.isArray(arr) ? arr : [])
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      .map((s) => s.trim().slice(0, 140))
      .slice(0, 3);

  const payload = {
    overview: (raw.overview || '').trim().slice(0, 260),
    fitPoints: cleanList(raw.fitPoints),
    fabricPoints: cleanList(raw.fabricPoints),
    qualityPoints: cleanList(raw.qualityPoints),
  };

  writeAiCache(cacheKey, payload, 60 * 60 * 1000);
  return {
    hasReviews: true,
    reviewCount: approved.length,
    averageRating,
    ...payload,
    cached: false,
    remainingQuota: quota.remaining,
    dailyLimit: quota.limit,
  };
}

export async function runProductDescriptionAi(params: {
  name: string;
  gender: 'women' | 'men' | 'unisex';
  category: string;
  collection: string;
  fabric: string;
  colorName?: string;
  notes?: string;
  ownerKey: string;
}) {
  const cacheKey = `copy:${sha256Hex([
    params.name,
    params.gender,
    params.category,
    params.collection,
    params.fabric,
    params.colorName ?? '',
    params.notes ?? '',
  ])}`;
  const cached = readAiCache<{
    description: string;
    fitNote: string;
    suggestedTags: string[];
  }>(cacheKey);
  if (cached) {
    const existingQuota = quotaStore.get(`product_copy:${params.ownerKey}`);
    const limit = AI_DAILY_LIMITS.product_copy;
    const used = existingQuota && existingQuota.resetDay === todayUtc() ? existingQuota.count : 0;
    return {
      draftOnly: true,
      approved: false,
      ...cached,
      cached: true,
      remainingQuota: Math.max(0, limit - used),
      dailyLimit: limit,
    };
  }

  const quota = consumeAiQuota(params.ownerKey, 'product_copy');
  if (!quota.allowed) {
    throw new AiBackendError(
      429,
      'Daily product description draft limit reached. It resets at midnight UTC.',
      'quota_exceeded',
    );
  }

  const raw = await callGeminiJson<{
    description?: string;
    fitNote?: string;
    suggestedTags?: string[];
  }>({
    systemInstruction: [
      'You are an editorial copywriter for VASTRA, a quiet luxury fashion house.',
      'Draft restrained, factual product copy strictly from the given product details.',
      'Never invent prices, stock counts, awards, sustainability certifications, or origin countries not explicitly provided.',
      'Keep description to 2-3 crisp sentences (max 90 words), fitNote to 1 short sentence, and suggestedTags to 3-6 lowercase keywords.',
    ].join(' '),
    input: JSON.stringify({
      name: params.name,
      gender: params.gender,
      category: params.category,
      collection: params.collection,
      fabric: params.fabric,
      colorName: params.colorName || undefined,
      notes: params.notes || undefined,
    }),
    schema: {
      type: 'object',
      properties: {
        description: { type: 'string' },
        fitNote: { type: 'string' },
        suggestedTags: { type: 'array', items: { type: 'string' } },
      },
      required: ['description', 'fitNote', 'suggestedTags'],
    },
  });

  const payload = {
    description: (raw.description || '').trim().slice(0, 1200),
    fitNote: (raw.fitNote || '').trim().slice(0, 220),
    suggestedTags: (Array.isArray(raw.suggestedTags) ? raw.suggestedTags : [])
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .map((t) => t.trim().toLowerCase().slice(0, 32))
      .slice(0, 6),
  };

  writeAiCache(cacheKey, payload, 30 * 60 * 1000);
  return {
    draftOnly: true,
    approved: false,
    ...payload,
    cached: false,
    remainingQuota: quota.remaining,
    dailyLimit: quota.limit,
  };
}

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  text: string;
}

export function groundChatProductIds(
  candidateIds: unknown,
  products: Product[],
  maxItems = 4,
): string[] {
  if (!Array.isArray(candidateIds)) return [];
  const activeIds = new Set(products.filter((p) => p.active).map((p) => p.id));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const rawId of candidateIds) {
    if (typeof rawId !== 'string') continue;
    const id = rawId.trim();
    if (!id || !activeIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= maxItems) break;
  }
  return out;
}

export async function runCatalogChatAi(params: {
  message: string;
  history: ChatTurnInput[];
  ownerKey: string;
  products: Product[];
  reviews: Review[];
}) {
  const cleanMessage = params.message.trim().slice(0, 800);
  if (!cleanMessage) {
    throw new AiBackendError(400, 'Please enter a question about our clothing or collection.');
  }

  const quota = consumeAiQuota(params.ownerKey, 'catalog_chat');
  if (!quota.allowed) {
    throw new AiBackendError(
      429,
      'You have reached your daily chat limit. It resets at midnight UTC.',
      'quota_exceeded',
    );
  }

  const activeProducts = params.products.filter((p) => p.active);
  const approvedReviews = params.reviews.filter((r) => r.status === 'approved');

  const formatUsd = (cents: number) => {
    const val = cents / 100;
    return Number.isInteger(val) ? `$${val}` : `$${val.toFixed(2)}`;
  };

  const queryTerms = cleanMessage
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const rankedProducts = [...activeProducts].sort((a, b) => {
    const scoreOf = (p: Product) => {
      const hay = `${p.name} ${p.category} ${p.collection} ${p.fabric} ${p.tags.join(' ')} ${p.description}`.toLowerCase();
      return queryTerms.reduce((acc, term) => (hay.includes(term) ? acc + 1 : acc), 0);
    };
    return scoreOf(b) - scoreOf(a);
  });

  const catalogDossiers = rankedProducts
    .slice(0, 40)
    .map((p) => {
      const productReviews = approvedReviews.filter((r) => r.productId === p.id);
      const avgRating =
        productReviews.length > 0
          ? (productReviews.reduce((s, r) => s + Number(r.rating || 0), 0) / productReviews.length).toFixed(1)
          : null;
      const inStockVariants = p.variants.filter((v) => v.stock > 0);
      const variantLines = p.variants
        .map((v) => `${v.colorName} ${v.size}: ${v.stock > 0 ? `${v.stock} in stock` : 'sold out'}`)
        .join('; ');
      const reviewLines = productReviews
        .slice(0, 2)
        .map((r) => `  - ${r.rating}/5 "${r.title}": ${r.body.slice(0, 180)}`)
        .join('\n');

      return [
        `PRODUCT: ${p.name}`,
        `ID: ${p.id} | SKU: ${p.sku} | GENDER: ${p.gender} | CATEGORY: ${p.category} | COLLECTION: ${p.collection}`,
        `EXACT PRICE: ${formatUsd(p.priceCents)} USD${p.compareAtCents ? ` (was ${formatUsd(p.compareAtCents)} USD)` : ''}`,
        `DESCRIPTION: ${p.description}`,
        `FABRIC: ${p.fabric}`,
        `FIT: ${p.fitNote}`,
        `CARE: ${p.care}`,
        `ORIGIN: ${p.origin}`,
        `AVAILABILITY: ${inStockVariants.length > 0 ? 'In stock' : 'Sold out'} (${variantLines})`,
        avgRating
          ? `PUBLISHED REVIEWS (${productReviews.length}, avg ${avgRating}/5):\n${reviewLines}`
          : 'PUBLISHED REVIEWS: None yet.',
      ].join('\n');
    })
    .join('\n\n---\n\n');

  const safeHistory = params.history
    .slice(-8)
    .filter((t) => (t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string' && t.text.trim().length > 0)
    .map((t) => `${t.role === 'user' ? 'Shopper' : 'Assistant'}: ${t.text.trim().slice(0, 800)}`)
    .join('\n');

  const promptText = [
    '=== VASTRA CATALOG DOSSIERS ===',
    catalogDossiers,
    safeHistory ? `\n=== RECENT CONVERSATION ===\n${safeHistory}` : '',
    `\n=== SHOPPER QUESTION ===\n${cleanMessage}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const raw = await callGeminiJson<{
    reply?: string;
    referencedProductIds?: string[];
    followUpSuggestions?: string[];
  }>({
    thinkingLevel: 'low',
    systemInstruction: [
      'You are the VASTRA Client Desk AI assistant for a quiet luxury fashion house.',
      'Answer shopper questions about clothing descriptions, fabrics, composition, care instructions, fit notes, origins, colors, sizes, pricing, availability, styling pairings, and published reviews strictly using the matching VASTRA CATALOG DOSSIER.',
      'Rules:',
      '1. Never invent or mix facts across products. Double-check the EXACT PRICE, FABRIC, CARE, ORIGIN, and AVAILABILITY inside the specific PRODUCT dossier you are describing before writing them.',
      '2. If a user asks about an item VASTRA does not carry, politely state that and suggest up to 3 closest real alternatives from the dossiers.',
      '3. When mentioning a price, copy the EXACT PRICE string verbatim from that product dossier (e.g. "$112 USD"), and briefly note checkout converts currencies if helpful.',
      '4. Keep reply warm, clear, concise (plain text, max 130 words; short paragraphs or "• " bullets are fine—no markdown headings, bold asterisks, or code blocks).',
      '5. List the exact ID values you referenced in referencedProductIds (max 4, real IDs only).',
      '6. Provide 2-3 short follow-up question suggestions (each under 8 words) in followUpSuggestions.',
    ].join(' '),
    input: promptText,
    schema: {
      type: 'object',
      properties: {
        reply: { type: 'string' },
        referencedProductIds: { type: 'array', items: { type: 'string' } },
        followUpSuggestions: { type: 'array', items: { type: 'string' } },
      },
      required: ['reply', 'referencedProductIds', 'followUpSuggestions'],
    },
  });

  const referencedIds = groundChatProductIds(raw.referencedProductIds, activeProducts, 4);
  let reply =
    (raw.reply || '').trim().slice(0, 1200) ||
    'I could not find matching details right now. Please ask about a specific VASTRA garment or collection.';

  // Deterministic guardrail: if the reply describes a single product and cites a wrong dollar amount,
  // replace it with the authoritative catalog price from activeProducts.
  if (referencedIds.length === 1) {
    const product = activeProducts.find((p) => p.id === referencedIds[0]);
    if (product) {
      const exactPrice = formatUsd(product.priceCents);
      const validCents = new Set<number>([product.priceCents]);
      if (product.compareAtCents) validCents.add(product.compareAtCents);
      reply = reply.replace(/\$(\d+(?:\.\d{1,2})?)/g, (match, numStr: string) => {
        const cents = Math.round(Number(numStr) * 100);
        return validCents.has(cents) ? match : exactPrice;
      });
    }
  }

  const followUpSuggestions = (Array.isArray(raw.followUpSuggestions) ? raw.followUpSuggestions : [])
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.trim().slice(0, 64))
    .slice(0, 3);

  return {
    reply,
    referencedProductIds: referencedIds,
    followUpSuggestions,
    remainingQuota: quota.remaining,
    dailyLimit: quota.limit,
  };
}

