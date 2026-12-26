import {
  formatFriendlyAiError,
  sanitizeGuestSessionId,
  type CatalogChatResponse,
  type ReviewSummaryResponse,
  type VisualSearchResponse,
  type WardrobeTagData,
  type WardrobeTagResponse,
} from './aiGrounding';
import { getAuthToken } from './api';

const GUEST_SESSION_KEY = 'vastra_ai_guest_session_v1';

export class AiServiceError extends Error {
  status?: number;
  code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getOrCreateAiGuestSessionId(): string {
  try {
    const existing = sanitizeGuestSessionId(window.sessionStorage.getItem(GUEST_SESSION_KEY));
    if (existing.length >= 8) return existing;
    const bytes = new Uint8Array(12);
    window.crypto.getRandomValues(bytes);
    const created = `g_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
    window.sessionStorage.setItem(GUEST_SESSION_KEY, created);
    return created;
  } catch {
    return `g_${Date.now().toString(36)}`;
  }
}

async function postAiApi<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const guestSessionId = getOrCreateAiGuestSessionId();
  const bearer = getAuthToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-vastra-guest-id': guestSessionId,
  };
  if (bearer) {
    headers.Authorization = `Bearer ${bearer}`;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...payload,
        guestSessionId,
      }),
    });
  } catch {
    throw new AiServiceError(
      formatFriendlyAiError(undefined, 'Unable to reach the AI service right now. Please check your connection.'),
    );
  }

  const data = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!response.ok) {
    throw new AiServiceError(
      formatFriendlyAiError(response.status, data.error),
      response.status,
      data.code,
    );
  }

  return data as T;
}

export async function runVisualSearch(params: {
  imageBase64: string;
  mimeType: string;
  consentGranted: boolean;
  userId?: string | null;
}): Promise<VisualSearchResponse> {
  if (params.consentGranted) {
    void import('./firebaseAiDb').then((m) => m.recordAiConsentInFirestore('visual_search')).catch(() => undefined);
  }
  return postAiApi<VisualSearchResponse>('/api/ai/visual-search', {
    imageBase64: params.imageBase64,
    mimeType: params.mimeType,
    consentGranted: params.consentGranted,
  });
}

export async function tagWardrobePhoto(params: {
  imageBase64: string;
  mimeType: string;
  consentGranted: boolean;
  userId?: string | null;
}): Promise<WardrobeTagResponse> {
  if (params.consentGranted) {
    void import('./firebaseAiDb').then((m) => m.recordAiConsentInFirestore('wardrobe_tag')).catch(() => undefined);
  }
  return postAiApi<WardrobeTagResponse>('/api/ai/wardrobe-tag', {
    imageBase64: params.imageBase64,
    mimeType: params.mimeType,
    consentGranted: params.consentGranted,
  });
}

export async function updateWardrobeItemTags(params: {
  itemId: string;
  tags: Omit<WardrobeTagData, 'materialHint'>;
  userId?: string | null;
}): Promise<{ updated: boolean; itemId: string }> {
  const { updateWardrobeItemInFirestore } = await import('./firebaseAiDb');
  const updated = await updateWardrobeItemInFirestore(params.itemId, params.tags);
  return { updated, itemId: params.itemId };
}

export async function deleteWardrobeItem(params: {
  itemId: string;
  userId?: string | null;
}): Promise<{ deleted: boolean; itemId: string }> {
  const { deleteWardrobeItemFromFirestore } = await import('./firebaseAiDb');
  const deleted = await deleteWardrobeItemFromFirestore(params.itemId);
  return { deleted, itemId: params.itemId };
}

export async function fetchReviewSummary(params: {
  productId: string;
  userId?: string | null;
}): Promise<ReviewSummaryResponse> {
  return postAiApi<ReviewSummaryResponse>('/api/ai/review-summary', {
    productId: params.productId,
  });
}

export async function askCatalogChat(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<CatalogChatResponse> {
  return postAiApi<CatalogChatResponse>('/api/ai/chat', {
    message: params.message,
    history: params.history,
  });
}
