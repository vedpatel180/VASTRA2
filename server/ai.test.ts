import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_DAILY_LIMITS,
  AiBackendError,
  consumeAiQuota,
  groundChatProductIds,
  normalizeHexColor,
  resetAiStateForTests,
  runReviewSummaryAi,
  runVisualSearchAi,
  runWardrobeTagAi,
  sanitizeOwnerKey,
  validateBase64Photo,
} from './ai.ts';

test('consumeAiQuota enforces daily per-owner limits and resets on new UTC day', () => {
  resetAiStateForTests();
  const limit = AI_DAILY_LIMITS.visual_search;
  for (let i = 0; i < limit; i++) {
    const res = consumeAiQuota('user_1', 'visual_search', '2026-12-25');
    assert.equal(res.allowed, true);
    assert.equal(res.remaining, limit - 1 - i);
  }
  const blocked = consumeAiQuota('user_1', 'visual_search', '2026-12-25');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  const nextDay = consumeAiQuota('user_1', 'visual_search', '2026-12-26');
  assert.equal(nextDay.allowed, true);
  assert.equal(nextDay.remaining, limit - 1);
});

test('validateBase64Photo rejects disallowed MIME types and oversized data', () => {
  assert.throws(
    () => validateBase64Photo('a'.repeat(64), 'image/svg+xml'),
    (err: unknown) => err instanceof AiBackendError && err.status === 400,
  );
  const validTiny = Buffer.alloc(128, 7).toString('base64');
  const ok = validateBase64Photo(validTiny, 'image/jpeg');
  assert.equal(ok.mimeType, 'image/jpeg');
  assert.equal(ok.byteLength, 128);
});

test('runVisualSearchAi and runWardrobeTagAi enforce explicit consent before calling Gemini', async () => {
  const validTiny = Buffer.alloc(128, 7).toString('base64');
  await assert.rejects(
    () =>
      runVisualSearchAi({
        imageBase64: validTiny,
        mimeType: 'image/png',
        consentGranted: false,
        ownerKey: 'guest_test',
        products: [],
      }),
    (err: unknown) => err instanceof AiBackendError && err.code === 'consent_required',
  );
  await assert.rejects(
    () =>
      runWardrobeTagAi({
        imageBase64: validTiny,
        mimeType: 'image/png',
        consentGranted: false,
        ownerKey: 'guest_test',
      }),
    (err: unknown) => err instanceof AiBackendError && err.code === 'consent_required',
  );
});

test('runReviewSummaryAi never invents points when a product has zero published reviews', async () => {
  resetAiStateForTests();
  const res = await runReviewSummaryAi({
    productId: 'vtr-none',
    ownerKey: 'guest_test',
    reviews: [],
  });
  assert.equal(res.hasReviews, false);
  assert.equal(res.reviewCount, 0);
  assert.equal(res.averageRating, null);
  assert.deepEqual(res.fitPoints, []);
  assert.deepEqual(res.fabricPoints, []);
  assert.deepEqual(res.qualityPoints, []);
});

test('sanitizeOwnerKey and normalizeHexColor produce safe bounded outputs', () => {
  assert.equal(sanitizeOwnerKey('user:123/../../etc'), 'user123etc');
  assert.equal(sanitizeOwnerKey(''), 'guest_default');
  assert.equal(normalizeHexColor('#abc'), '#AABBCC');
  assert.equal(normalizeHexColor('bad-hex'), '#2C2B29');
});

test('catalog_chat enforces daily limit of 40 and groundChatProductIds drops invalid or inactive IDs', () => {
  resetAiStateForTests();
  assert.equal(AI_DAILY_LIMITS.catalog_chat, 40);
  for (let i = 0; i < 40; i++) {
    assert.equal(consumeAiQuota('chat_user', 'catalog_chat', '2026-12-25').allowed, true);
  }
  assert.equal(consumeAiQuota('chat_user', 'catalog_chat', '2026-12-25').allowed, false);

  const mockProducts = ['p1', 'p2', 'p3', 'p4', 'p5', 'inactive'].map((id) => ({
    id,
    active: id !== 'inactive',
  })) as never;

  const grounded = groundChatProductIds(['fake', 'p1', 'inactive', 'p1', 'p2', 'p3', 'p4', 'p5'], mockProducts, 4);
  assert.deepEqual(grounded, ['p1', 'p2', 'p3', 'p4']);
  assert.deepEqual(groundChatProductIds('not-an-array', mockProducts, 4), []);
});
