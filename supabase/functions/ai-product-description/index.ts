import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { GeminiEdgeError, runStructuredGeminiJson } from '../_shared/gemini.ts';
import {
  consumeFeatureQuota,
  getEdgeSupabaseAdmin,
  readCachedPayload,
  sha256Hex,
  writeCachedPayload,
} from '../_shared/supabaseAdmin.ts';

const DAILY_LIMIT = 40;
const CACHE_TTL_SECONDS = 1800;

interface GeminiDescriptionJson {
  description: string;
  fitNote: string;
  suggestedTags: string[];
}

const DESCRIPTION_SCHEMA = {
  type: 'object',
  properties: {
    description: {
      type: 'string',
      description: 'Refined luxury editorial product description (2-3 sentences, 40-85 words). Ground strictly in provided attributes.',
    },
    fitNote: {
      type: 'string',
      description: 'Short tailoring/fit sentence without inventing unstated measurements.',
    },
    suggestedTags: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 6 concise lowercase search tags derived strictly from product details.',
    },
  },
  required: ['description', 'fitNote', 'suggestedTags'],
};

function constantTimeEquals(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyAdminCaller(req: Request): Promise<{ ok: true; actor: string } | { ok: false; status: number; message: string }> {
  const configuredSecret = Deno.env.get('ADMIN_EDGE_SECRET')?.trim() || '';
  const providedSecret = req.headers.get('x-vastra-admin-secret')?.trim() || '';

  if (configuredSecret && providedSecret && constantTimeEquals(configuredSecret, providedSecret)) {
    return { ok: true, actor: 'admin:edge_secret' };
  }

  const authHeader = req.headers.get('authorization')?.trim() || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.split('.').length === 3) {
      const supabase = getEdgeSupabaseAdmin();
      const { data: userRes, error: authErr } = await supabase.auth.getUser(token);
      if (!authErr && userRes?.user?.id) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', userRes.user.id)
          .maybeSingle();
        if (profile && (profile as { role?: string }).role === 'admin') {
          return { ok: true, actor: `admin:${userRes.user.id}` };
        }
        return { ok: false, status: 403, message: 'Admin privileges required to generate product descriptions.' };
      }
    }
  }

  return { ok: false, status: 401, message: 'Admin authentication required.' };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  try {
    const auth = await verifyAdminCaller(req);
    if (!auth.ok) {
      return jsonResponse({ error: auth.message }, auth.status);
    }

    const body = (await req.json().catch(() => ({}))) as {
      name?: unknown;
      gender?: unknown;
      category?: unknown;
      collection?: unknown;
      fabric?: unknown;
      colorName?: unknown;
      notes?: unknown;
    };

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const gender = typeof body.gender === 'string' ? body.gender.trim().slice(0, 20) : '';
    const category = typeof body.category === 'string' ? body.category.trim().slice(0, 60) : '';
    const collection = typeof body.collection === 'string' ? body.collection.trim().slice(0, 80) : '';
    const fabric = typeof body.fabric === 'string' ? body.fabric.trim().slice(0, 200) : '';
    const colorName = typeof body.colorName === 'string' ? body.colorName.trim().slice(0, 40) : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';

    if (name.length < 3 || category.length < 2 || fabric.length < 3) {
      return jsonResponse(
        { error: 'Please provide product name, category, and fabric composition before generating copy.' },
        400,
      );
    }

    const supabase = getEdgeSupabaseAdmin();
    const cacheKey = `prod_copy:${await sha256Hex(
      JSON.stringify({ name, gender, category, collection, fabric, colorName, notes }),
    )}`;

    const cached = await readCachedPayload<Record<string, unknown>>(supabase, cacheKey);
    if (cached) {
      return jsonResponse({ ...cached, cached: true }, 200);
    }

    const quota = await consumeFeatureQuota(supabase, auth.actor, 'product_copy', DAILY_LIMIT);
    if (!quota.allowed) {
      return jsonResponse(
        {
          error: `Daily description generator limit reached (${DAILY_LIMIT}/${DAILY_LIMIT}). Please try again tomorrow.`,
          remainingQuota: 0,
          dailyLimit: DAILY_LIMIT,
        },
        429,
      );
    }

    const systemInstruction = [
      'You are the editorial copywriter for VASTRA, an architectural quiet-luxury fashion house.',
      'Write restrained, factual product descriptions suitable for direct human approval before publishing.',
      'STRICT RULES:',
      '1. Use ONLY the provided garment details. NEVER invent prices, stock quantities, certifications, awards, or unstated origins.',
      '2. Avoid hype words, exclamation marks, or emojis.',
      '3. Keep description to 2-3 calm sentences (40-85 words).',
    ].join(' ');

    const draft = await runStructuredGeminiJson<GeminiDescriptionJson>({
      model: 'gemini-helium',
      systemInstruction,
      schema: DESCRIPTION_SCHEMA,
      prompt: JSON.stringify({ name, gender, category, collection, fabric, colorName, notes }),
    });

    const payload = {
      draftOnly: true,
      approved: false,
      description: (draft.description || '').trim().slice(0, 1000),
      fitNote: (draft.fitNote || '').trim().slice(0, 220),
      suggestedTags: Array.isArray(draft.suggestedTags)
        ? draft.suggestedTags
            .map((t) => String(t).toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').slice(0, 32))
            .filter(Boolean)
            .slice(0, 6)
        : [],
      remainingQuota: quota.remaining,
      dailyLimit: DAILY_LIMIT,
      cached: false,
    };

    await writeCachedPayload(supabase, cacheKey, 'product_copy', payload, CACHE_TTL_SECONDS);
    return jsonResponse(payload, 200);
  } catch (err) {
    if (err instanceof GeminiEdgeError) {
      return jsonResponse({ error: err.message, code: err.code }, err.status);
    }
    const msg = err instanceof Error ? err.message : 'Unable to generate description draft right now.';
    return jsonResponse({ error: msg }, 500);
  }
});
