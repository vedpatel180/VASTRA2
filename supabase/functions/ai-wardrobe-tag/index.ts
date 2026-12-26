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
const CACHE_TTL_SECONDS = 900;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface GeminiWardrobeTagJson {
  clothingType: string;
  colorName: string;
  colorHex: string;
  pattern: string;
  season: string;
  materialHint: string;
  styleNotes: string;
}

const WARDROBE_TAG_SCHEMA = {
  type: 'object',
  properties: {
    clothingType: {
      type: 'string',
      description: 'Specific garment category (e.g., Trench Coat, Silk Shirt, Pleated Trousers, Knit Sweater, Loafer, Handbag).',
    },
    colorName: {
      type: 'string',
      description: 'Concise color name (e.g., Charcoal, Ivory, Muted Olive, Espresso).',
    },
    colorHex: {
      type: 'string',
      description: 'Closest 6-digit hex color code (e.g., #2C2B29).',
    },
    pattern: { type: 'string' },
    season: { type: 'string' },
    materialHint: { type: 'string' },
    styleNotes: { type: 'string' },
  },
  required: ['clothingType', 'colorName', 'colorHex', 'pattern', 'season', 'materialHint', 'styleNotes'],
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

  try {
    const supabase = getEdgeSupabaseAdmin();

    // DELETE: Remove a saved wardrobe item & its private photo (owner-verified)
    if (req.method === 'DELETE') {
      const body = (await req.json().catch(() => ({}))) as {
        itemId?: string;
        guestSessionId?: string;
        userId?: string;
      };
      const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
      if (!itemId) {
        return jsonResponse({ error: 'Missing wardrobe item ID.' }, 400);
      }
      const ownerKey = await deriveOwnerKey(req, body.userId, body.guestSessionId);
      const { data: existing } = await supabase
        .from('wardrobe_items')
        .select('id, storage_path, owner_key')
        .eq('id', itemId)
        .eq('owner_key', ownerKey)
        .maybeSingle();

      if (existing?.storage_path) {
        await supabase.storage.from('wardrobe-photos').remove([existing.storage_path]);
      }
      await supabase.from('wardrobe_items').delete().eq('id', itemId).eq('owner_key', ownerKey);
      return jsonResponse({ deleted: true, itemId }, 200);
    }

    // PATCH: Save user corrections to clothing type, color, season, or notes
    if (req.method === 'PATCH') {
      const body = (await req.json().catch(() => ({}))) as {
        itemId?: string;
        clothingType?: string;
        colorName?: string;
        colorHex?: string;
        pattern?: string;
        season?: string;
        styleNotes?: string;
        guestSessionId?: string;
        userId?: string;
      };
      const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
      const clothingType = typeof body.clothingType === 'string' ? body.clothingType.trim().slice(0, 60) : '';
      const colorName = typeof body.colorName === 'string' ? body.colorName.trim().slice(0, 40) : '';
      if (!itemId || !clothingType || !colorName) {
        return jsonResponse({ error: 'Clothing type and color are required.' }, 400);
      }
      const ownerKey = await deriveOwnerKey(req, body.userId, body.guestSessionId);
      const { error } = await supabase
        .from('wardrobe_items')
        .update({
          clothing_type: clothingType,
          color_name: colorName,
          color_hex: normalizeHex(body.colorHex || ''),
          pattern: (body.pattern || 'Solid').trim().slice(0, 40),
          season: (body.season || 'All-season').trim().slice(0, 40),
          style_notes: (body.styleNotes || '').trim().slice(0, 220),
          user_corrected: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', itemId)
        .eq('owner_key', ownerKey);

      if (error) {
        return jsonResponse({ error: 'Unable to update wardrobe tags in Supabase.' }, 500);
      }
      return jsonResponse({ updated: true, itemId }, 200);
    }

    if (req.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405);
    }

    const body = (await req.json().catch(() => ({}))) as {
      imageBase64?: unknown;
      mimeType?: unknown;
      consentGranted?: unknown;
      guestSessionId?: string;
      userId?: string;
    };

    if (body.consentGranted !== true) {
      return jsonResponse(
        { error: 'Please grant photo-processing consent before tagging this garment.' },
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

    const ownerKey = await deriveOwnerKey(req, body.userId, body.guestSessionId);

    // Log consent receipt (non-blocking if optional table not yet migrated)
    try {
      await supabase.from('ai_photo_consents').insert({
        owner_key: ownerKey,
        feature: 'wardrobe_tag',
        consent_version: 'v1',
      });
    } catch {
      // Optional table
    }

    const imgHash = await sha256Hex(rawBase64.slice(0, 65536) + `:${byteSize}:${mimeType}`);
    const cacheKey = `ward_tag:${imgHash}`;

    let tags: GeminiWardrobeTagJson | null = await readCachedPayload<GeminiWardrobeTagJson>(supabase, cacheKey);
    let cached = Boolean(tags);
    let remainingQuota = DAILY_LIMIT;

    if (!tags) {
      const quota = await consumeFeatureQuota(supabase, ownerKey, 'wardrobe_tag', DAILY_LIMIT);
      if (!quota.allowed) {
        return jsonResponse(
          {
            error: `Daily wardrobe tagging limit reached (${DAILY_LIMIT}/${DAILY_LIMIT}). Please try again tomorrow.`,
            remainingQuota: 0,
            dailyLimit: DAILY_LIMIT,
          },
          429,
        );
      }
      remainingQuota = quota.remaining;

      const systemInstruction = [
        'You are a careful luxury garment archivist.',
        'Identify the primary clothing item or accessory visible in the photo.',
        'Be factual and conservative—only describe what is clearly visible. Do not invent brand names.',
        'Return concise values: clothingType (e.g., Cashmere Coat, Silk Shirt), colorName, colorHex (#RRGGBB), pattern, season, materialHint (say "Visible weave/appearance" if uncertain), and short styleNotes.',
      ].join(' ');

      tags = await runStructuredGeminiJson<GeminiWardrobeTagJson>({
        model: 'gemini-helium',
        systemInstruction,
        schema: WARDROBE_TAG_SCHEMA,
        prompt: [
          { type: 'image', mime_type: mimeType, data: rawBase64 },
          { type: 'text', text: 'Detect the clothing type, dominant color, pattern, season, and visible fabric cues.' },
        ],
      });

      await writeCachedPayload(supabase, cacheKey, 'wardrobe_tag', tags, CACHE_TTL_SECONDS);
      cached = false;
    }

    const normalized = {
      clothingType: (tags.clothingType || 'Garment').trim().slice(0, 60),
      colorName: (tags.colorName || 'Neutral').trim().slice(0, 40),
      colorHex: normalizeHex(tags.colorHex || ''),
      pattern: (tags.pattern || 'Solid').trim().slice(0, 40),
      season: (tags.season || 'All-season').trim().slice(0, 40),
      materialHint: (tags.materialHint || '').trim().slice(0, 120),
      styleNotes: (tags.styleNotes || '').trim().slice(0, 220),
    };

    // Persist metadata in wardrobe_items when table exists (keeps photo optional & deletable)
    let itemId = crypto.randomUUID();
    try {
      const { data: inserted } = await supabase
        .from('wardrobe_items')
        .insert({
          owner_key: ownerKey,
          image_mime_type: mimeType,
          detected_type: normalized.clothingType,
          detected_color_name: normalized.colorName,
          detected_color_hex: normalized.colorHex,
          clothing_type: normalized.clothingType,
          color_name: normalized.colorName,
          color_hex: normalized.colorHex,
          pattern: normalized.pattern,
          season: normalized.season,
          material_hint: normalized.materialHint,
          style_notes: normalized.styleNotes,
          user_corrected: false,
        })
        .select('id')
        .maybeSingle();
      if (inserted?.id) {
        itemId = inserted.id;
      }
    } catch {
      // Optional table fallback before 0003 migration
    }

    return jsonResponse(
      {
        itemId,
        tags: normalized,
        userCorrected: false,
        remainingQuota,
        dailyLimit: DAILY_LIMIT,
        cached,
      },
      200,
    );
  } catch (err) {
    if (err instanceof GeminiEdgeError) {
      return jsonResponse({ error: err.message, code: err.code }, err.status);
    }
    const msg = err instanceof Error ? err.message : 'Unable to tag wardrobe photo right now.';
    return jsonResponse({ error: msg }, 500);
  }
});
