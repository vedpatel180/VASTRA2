import assert from 'node:assert/strict';
import test from 'node:test';
import { attemptChunkReloadOnce, isChunkLoadError } from './lazyWithRetry.ts';

test('isChunkLoadError identifies dynamic import and chunk errors across browsers', () => {
  assert.equal(
    isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://vastra20.vercel.app/assets/AccountView-CY4E2_5p.js')),
    true,
  );
  assert.equal(isChunkLoadError(new Error('Importing a module script failed.')), true);
  assert.equal(isChunkLoadError(new Error('error loading dynamically imported module')), true);
  assert.equal(isChunkLoadError(new Error('ChunkLoadError: Loading chunk 4 failed.')), true);
  assert.equal(isChunkLoadError(new Error('Unable to preload CSS for /assets/foo.css')), true);
  assert.equal(isChunkLoadError(new Error('Invalid email address')), false);
});

test('attemptChunkReloadOnce triggers reload once and respects cooldown window', () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };

  let reloadCount = 0;
  const reload = () => {
    reloadCount += 1;
  };

  assert.equal(attemptChunkReloadOnce(storage, reload, 10_000), true);
  assert.equal(reloadCount, 1);

  // Within 15s cooldown -> must NOT loop
  assert.equal(attemptChunkReloadOnce(storage, reload, 15_000), false);
  assert.equal(reloadCount, 1);

  // After cooldown -> allowed again
  assert.equal(attemptChunkReloadOnce(storage, reload, 30_000), true);
  assert.equal(reloadCount, 2);
});
