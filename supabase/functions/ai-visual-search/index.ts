import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { GeminiEdgeError, runStructuredGeminiJson } from '../_shared/gemini.ts';
import {
  consumeFeatureQuota,
  deriveOwnerKey,
  getEdgeSupabaseAdmin,
  readCachedPayload,
  sha256Hex,
  writeCachedPayload,
} from '../_shared/supabaseAdmin.ts';

const DAILY_LIMIT = 20;
const CACHE_TTL_SECONDS = 300;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface DbVariantRow {
  id: string;
  color_name: string;
  color_hex: string;
  size: string;
  stock: number;
}

interface DbProductRow {
  id: string;
  slug: string;
  sku: string;
  name: string;
  gender: string;
  category: string;
  collection: string;
  price_cents: number;
  fabric: string;
  images: string[] | null;
  object_position: string | null;
  tags: string[] | null;
  active: boolean;
  product_variants: DbVariantRow[] | null;
}

interface GeminiVisualSearchJson {
  detected: {
    clothingType: string;
    colorName: string;
    colorHex: string;
    styleNotes: string;
  };
  matches: Array<{
    productId: string;
    similarityNote: string;
    matchScore: number;
  }>;
}

const VISUAL_SEARCH_SCHEMA = {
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
};

function estimateBase64Bytes(base64: string): number {
  const clean = base64.replace(/\s+/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

function normalizeHex(raw: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(raw?.trim() || '') ? raw.trim() : '#2C2B29';
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      imageBase64?: unknown;
      mimeType?: unknown;
      consentGranted?: unknown;
      guestSessionId?: string;
      userId?: string;
    };

    if (body.consentGranted !== true) {
      return jsonResponse(
        { error: 'Please confirm consent before analyzing your photo.' },
        400,
      );
    }

    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    if (!ALLOWED_MIME.has(mimeType)) {
      return jsonResponse(
        { error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP photo.' },
        400,
      );
    }

    const rawBase64 =
      typeof body.imageBase64 === 'string'
        ? body.imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim()
        : '';
    if (!rawBase64 || !/^[A-Za-z0-9+/=\s]+$/.test(rawBase64)) {
      return jsonResponse({ error: 'Invalid photo data. Please choose another image.' }, 400);
    }

    const byteSize = estimateBase64Bytes(rawBase64);
    if (byteSize === 0 || byteSize > MAX_IMAGE_BYTES) {
      return jsonResponse({ error: 'Photo must be smaller than 4 MB.' }, 400);
    }

    const supabase = getEdgeSupabaseAdmin();
    const ownerKey = await deriveOwnerKey(req, body.userId, body.guestSessionId);

    // Record consent audit entry (non-blocking if optional table not yet created)
    try {
      await supabase.from('ai_photo_consents').insert({
        owner_key: ownerKey,
        feature: 'visual_search',
        consent_version: 'v1',
      });
    } catch {
      // Optional table fallback before 0003 migration
    }

    // 1. Fetch real active products & in-stock variants from Supabase
    const { data: productsData, error: prodErr } = await supabase
      .from('products')
      .select(
        'id, slug, sku, name, gender, category, collection, price_cents, fabric, images, object_position, tags, active, product_variants(id, color_name, color_hex, size, stock)',
      )
      .eq('active', true);

    if (prodErr) {
      return jsonResponse(
        { error: 'Unable to read catalog from Supabase. Ensure product tables are synced.' },
        503,
      );
    }

    const catalog = ((productsData as DbProductRow[] | null) ?? [])
      .map((p) => ({
        product: p,
        inStockVariants: (p.product_variants ?? []).filter((v) => v.stock > 0),
      }))
      .filter((entry) => entry.inStockVariants.length > 0);

    if (catalog.length === 0) {
      return jsonResponse({ error: 'No in-stock products available to match yet.' }, 503);
    }

    // 2. Check SHA-256 cache before calling Gemini
    const imgHash = await sha256Hex(rawBase64.slice(0, 65536) + `:${byteSize}:${mimeType}`);
    const catalogSignature = catalog.map((c) => c.product.id).sort().join(',');
    const cacheKey = `vis_srch:${await sha256Hex(`${imgHash}:${catalogSignature}`)}`;

    const cached = await readCachedPayload<Record<string, unknown>>(supabase, cacheKey);
    if (cached) {
      return jsonResponse({ ...cached, cached: true }, 200);
    }

    // 3. Enforce per-user / per-guest-session daily quota
    const quota = await consumeFeatureQuota(supabase, ownerKey, 'visual_search', DAILY_LIMIT);
    if (!quota.allowed) {
      return jsonResponse(
        {
          error: `Daily visual search limit reached (${DAILY_LIMIT}/${DAILY_LIMIT}). Please try again tomorrow.`,
          remainingQuota: 0,
          dailyLimit: DAILY_LIMIT,
        },
        429,
      );
    }

    const compactCatalog = catalog.map(({ product, inStockVariants }) => ({
      productId: product.id,
      name: product.name,
      gender: product.gender,
      category: product.category,
      collection: product.collection,
      fabric: product.fabric,
      colors: Array.from(new Set(inStockVariants.map((v) => v.color_name))),
      tags: product.tags ?? [],
    }));

    const systemInstruction = [
      'You are VASTRA Visual Search Analyst.',
      'Inspect the uploaded clothing or accessory photo and identify its garment type, dominant color, approximate hex code, and silhouette/style notes.',
      'Then select up to 4 most visually similar items STRICTLY from the provided IN-STOCK CATALOG JSON.',
      'NEVER invent product IDs, colors, fabrics, or prices. If no strong matches exist, return fewer items or an empty array.',
      'Keep matchScore between 0 and 100 and similarityNote under 20 words.',
    ].join(' ');

    const aiResult = await runStructuredGeminiJson<GeminiVisualSearchJson>({
      model: 'gemini-helium',
      systemInstruction,
      schema: VISUAL_SEARCH_SCHEMA,
      prompt: [
        { type: 'image', mime_type: mimeType, data: rawBase64 },
        {
          type: 'text',
          text: `Find visually similar VASTRA pieces from this in-stock catalog:\n${JSON.stringify(compactCatalog)}`,
        },
      ],
    });

    // 4. Authoritative grounding against live DB rows
    const byId = new Map(catalog.map((c) => [c.product.id, c]));
    const seen = new Set<string>();
    const verifiedMatches = [];

    for (const m of Array.isArray(aiResult.matches) ? aiResult.matches : []) {
      if (verifiedMatches.length >= 4) break;
      if (!m?.productId || seen.has(m.productId)) continue;
      const entry = byId.get(m.productId);
      if (!entry) continue;
      const firstVariant = entry.inStockVariants[0];
      if (!firstVariant) continue;

      seen.add(entry.product.id);
      verifiedMatches.push({
        productId: entry.product.id,
        slug: entry.product.slug,
        sku: entry.product.sku,
        name: entry.product.name,
        category: entry.product.category,
        collection: entry.product.collection,
        priceCents: entry.product.price_cents,
        image: Array.isArray(entry.product.images) ? entry.product.images[0] || '' : '',
        objectPosition: entry.product.object_position || '50% 20%',
        variantId: firstVariant.id,
        colorName: firstVariant.color_name,
        colorHex: firstVariant.color_hex,
        size: firstVariant.size,
        stock: firstVariant.stock,
        similarityNote: (m.similarityNote || '').trim().slice(0, 180) || 'Similar silhouette and tone.',
        matchScore: Math.min(100, Math.max(0, Math.round(Number(m.matchScore) || 0))),
      });
    }

    const payload = {
      detected: {
        clothingType: (aiResult.detected?.clothingType || 'Garment').trim().slice(0, 60),
        colorName: (aiResult.detected?.colorName || 'Neutral').trim().slice(0, 40),
        colorHex: normalizeHex(aiResult.detected?.colorHex || ''),
        styleNotes: (aiResult.detected?.styleNotes || '').trim().slice(0, 200),
      },
      matches: verifiedMatches,
      remainingQuota: quota.remaining,
      dailyLimit: DAILY_LIMIT,
      cached: false,
    };

    await writeCachedPayload(supabase, cacheKey, 'visual_search', payload, CACHE_TTL_SECONDS);
    return jsonResponse(payload, 200);
  } catch (err) {
    if (err instanceof GeminiEdgeError) {
      return jsonResponse({ error: err.message, code: err.code }, err.status);
    }
    const msg = err instanceof Error ? err.message : 'Unable to run visual search right now.';
    return jsonResponse({ error: msg }, 500);
  }
});
