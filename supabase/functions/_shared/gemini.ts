import { GoogleGenAI } from 'npm:@google/genai@2.32.0';

export class GeminiEdgeError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 502, code = 'GEMINI_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
  if (!apiKey) {
    throw new GeminiEdgeError(
      'GEMINI_API_KEY is not set in Supabase Secrets yet. Add it with `supabase secrets set GEMINI_API_KEY=...`.',
      503,
      'MISSING_GEMINI_SECRET',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function runStructuredGeminiJson<T>(options: {
  prompt: string | Array<Record<string, unknown>>;
  systemInstruction: string;
  schema: Record<string, unknown>;
  model?: string;
}): Promise<T> {
  const ai = getGeminiClient();
  const model = options.model ?? 'gemini-helium';

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: options.prompt as never,
        system_instruction: options.systemInstruction,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: options.schema,
        },
        store: false,
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        throw new GeminiEdgeError('Gemini returned an empty response. Please try again.', 502, 'EMPTY_RESPONSE');
      }
      return JSON.parse(raw) as T;
    } catch (err) {
      lastError = err;
      const errObj = err as { name?: string; message?: string; body?: unknown; statusCode?: number };
      const bodyStr =
        typeof errObj?.body === 'string'
          ? errObj.body
          : errObj?.body
            ? JSON.stringify(errObj.body)
            : '';
      const rawMsg = `${errObj?.name || 'Error'}: ${errObj?.message || String(err)} ${bodyStr}`;
      const safeMsg = rawMsg.replace(/AIza[0-9A-Za-z_-]{10,}|__AIST[0-9A-Za-z_-]{6,}/g, '[REDACTED]');
      console.error('GeminiEdgeError caught:', safeMsg);
      if (/429|RESOURCE_EXHAUSTED/i.test(safeMsg)) {
        throw new GeminiEdgeError(
          'Our styling assistant is experiencing high demand right now. Please try again in a moment.',
          429,
          'GEMINI_RATE_LIMIT',
        );
      }
      if (/401|403|API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(safeMsg)) {
        throw new GeminiEdgeError(
          'The GEMINI_API_KEY in Supabase Secrets is missing or invalid. Please add a valid Gemini API key (from aistudio.google.com/apikey) in Supabase Edge Function Secrets.',
          503,
          'INVALID_GEMINI_SECRET',
        );
      }
      if (attempt === 0 && /500|502|503|504|network|timeout/i.test(safeMsg)) {
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      if (err instanceof GeminiEdgeError) throw err;
      throw new GeminiEdgeError(
        'Unable to complete AI request right now. Please try again shortly.',
        502,
        'UPSTREAM_ERROR',
      );
    }
  }

  throw lastError instanceof GeminiEdgeError
    ? lastError
    : new GeminiEdgeError('Unable to complete AI request right now.', 502, 'UPSTREAM_ERROR');
}
