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

const DAILY_LIMIT = 30;
const CACHE_TTL_SECONDS = 3600;

interface DbReviewRow {
  id: string;
  rating: number;
  title: string;
  body: string;
  verified_purchase: boolean;
}

interface GeminiReviewSummaryJson {
  overview: string;
  fitPoints: string[];
  fabricPoints: string[];
  qualityPoints: string[];
}

const REVIEW_SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    overview: {
      type: 'string',
      description: '1 concise sentence summarizing only the real published reviews provided.',
    },
    fitPoints: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 3 short points strictly reflecting reviewer comments on fit/sizing. Empty if reviewers did not mention fit.',
    },
    fabricPoints: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 3 short points strictly reflecting reviewer comments on fabric/drape/feel. Empty if not mentioned.',
    },
    qualityPoints: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 3 short points strictly reflecting reviewer comments on construction/quality/finish. Empty if not mentioned.',
    },
  },
  required: ['overview', 'fitPoints', 'fabricPoints', 'qualityPoints'],
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      productId?: unknown;
      guestSessionId?: string;
      userId?: string;
    };

    const productId = typeof body.productId === 'string' ? body.productId.trim().slice(0, 100) : '';
    if (!productId || !/^[a-zA-Z0-9_-]+$/.test(productId)) {
      return jsonResponse({ error: 'Valid productId is required.' }, 400);
    }

    const supabase = getEdgeSupabaseAdmin();

    // 1. Fetch strictly REAL approved reviews for this product from Supabase
    const { data: reviewRows, error: revErr } = await supabase
      .from('reviews')
      .select('id, rating, title, body, verified_purchase')
      .eq('product_id', productId)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(60);

    if (revErr) {
      return jsonResponse({ error: 'Unable to read published reviews from Supabase.' }, 503);
    }

    const reviews = (reviewRows as DbReviewRow[] | null) ?? [];
    if (reviews.length === 0) {
      return jsonResponse(
        {
          hasReviews: false,
          reviewCount: 0,
          averageRating: null,
          overview: 'No published reviews yet to summarize.',
          fitPoints: [],
          fabricPoints: [],
          qualityPoints: [],
          cached: false,
        },
        200,
      );
    }

    const reviewCount = reviews.length;
    const averageRating = Number(
      (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviewCount).toFixed(1),
    );

    // 2. Cache keyed by productId + hash of actual approved reviews so any new/edited review invalidates cache
    const reviewFingerprint = await sha256Hex(
      JSON.stringify(reviews.map((r) => [r.id, r.rating, r.title, r.body])),
    );
    const cacheKey = `rev_sum:${productId}:${reviewFingerprint.slice(0, 24)}`;

    const cached = await readCachedPayload<Record<string, unknown>>(supabase, cacheKey);
    if (cached) {
      return jsonResponse({ ...cached, cached: true }, 200);
    }

    // 3. Enforce per-user / guest daily quota
    const ownerKey = await deriveOwnerKey(req, body.userId, body.guestSessionId);
    const quota = await consumeFeatureQuota(supabase, ownerKey, 'review_summary', DAILY_LIMIT);
    if (!quota.allowed) {
      return jsonResponse(
        {
          error: `Daily review summary limit reached (${DAILY_LIMIT}/${DAILY_LIMIT}). Please try again tomorrow.`,
          remainingQuota: 0,
          dailyLimit: DAILY_LIMIT,
        },
        429,
      );
    }

    const compactReviews = reviews.map((r) => ({
      rating: r.rating,
      verified: Boolean(r.verified_purchase),
      title: String(r.title || '').slice(0, 120),
      body: String(r.body || '').slice(0, 500),
    }));

    const systemInstruction = [
      'You summarize real customer reviews for a luxury fashion brand.',
      'STRICT GROUNDING RULES:',
      '1. Use ONLY facts explicitly mentioned in the provided reviews array.',
      '2. NEVER invent reviewer feedback, ratings, fit guidance, fabric details, or quality claims.',
      '3. If reviewers did not mention fit, return an empty fitPoints array. Same for fabricPoints and qualityPoints.',
      '4. Keep each bullet under 16 words, neutral and concise.',
    ].join(' ');

    const summary = await runStructuredGeminiJson<GeminiReviewSummaryJson>({
      model: 'gemini-helium',
      systemInstruction,
      schema: REVIEW_SUMMARY_SCHEMA,
      prompt: `Summarize these ${reviewCount} real published reviews (average ${averageRating}/5):\n${JSON.stringify(compactReviews)}`,
    });

    const payload = {
      hasReviews: true,
      reviewCount,
      averageRating,
      overview: (summary.overview || '').trim().slice(0, 240),
      fitPoints: Array.isArray(summary.fitPoints)
        ? summary.fitPoints.map((s) => String(s).trim().slice(0, 140)).filter(Boolean).slice(0, 3)
        : [],
      fabricPoints: Array.isArray(summary.fabricPoints)
        ? summary.fabricPoints.map((s) => String(s).trim().slice(0, 140)).filter(Boolean).slice(0, 3)
        : [],
      qualityPoints: Array.isArray(summary.qualityPoints)
        ? summary.qualityPoints.map((s) => String(s).trim().slice(0, 140)).filter(Boolean).slice(0, 3)
        : [],
      remainingQuota: quota.remaining,
      dailyLimit: DAILY_LIMIT,
      cached: false,
    };

    await writeCachedPayload(supabase, cacheKey, 'review_summary', payload, CACHE_TTL_SECONDS);
    return jsonResponse(payload, 200);
  } catch (err) {
    if (err instanceof GeminiEdgeError) {
      return jsonResponse({ error: err.message, code: err.code }, err.status);
    }
    const msg = err instanceof Error ? err.message : 'Unable to summarize reviews right now.';
    return jsonResponse({ error: msg }, 500);
  }
});
