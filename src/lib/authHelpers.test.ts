import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatGoogleAuthError,
  getFirebaseAuthErrorCode,
  shouldFallbackToRedirect,
} from './authHelpers.ts';

test('getFirebaseAuthErrorCode reads explicit code and parses Firebase error messages', () => {
  assert.equal(getFirebaseAuthErrorCode({ code: 'auth/popup-blocked' }), 'auth/popup-blocked');
  assert.equal(
    getFirebaseAuthErrorCode(new Error('Firebase: Error (auth/popup-blocked).')),
    'auth/popup-blocked',
  );
  assert.equal(getFirebaseAuthErrorCode(new Error('Something else')), '');
});

test('shouldFallbackToRedirect falls back on popup-blocked only outside iframes', () => {
  assert.equal(shouldFallbackToRedirect('auth/popup-blocked', false), true);
  assert.equal(shouldFallbackToRedirect('auth/popup-blocked', true), false);
  assert.equal(shouldFallbackToRedirect('auth/operation-not-supported-in-this-environment', false), true);
  assert.equal(shouldFallbackToRedirect('auth/popup-closed-by-user', false), false);
  assert.equal(shouldFallbackToRedirect('auth/unauthorized-domain', false), false);
});

test('formatGoogleAuthError maps raw Firebase codes to clear user-facing copy', () => {
  const blocked = formatGoogleAuthError(new Error('Firebase: Error (auth/popup-blocked).'), false);
  assert.ok(!blocked.includes('Firebase: Error'));
  assert.ok(blocked.toLowerCase().includes('popup'));

  const iframeBlocked = formatGoogleAuthError({ code: 'auth/popup-blocked' }, true);
  assert.ok(iframeBlocked.toLowerCase().includes('new tab'));

  const cancelled = formatGoogleAuthError({ code: 'auth/popup-closed-by-user' }, false);
  assert.ok(cancelled.toLowerCase().includes('cancelled'));

  const unauthorized = formatGoogleAuthError({ code: 'auth/unauthorized-domain' }, false);
  assert.ok(unauthorized.includes('Authorized domains'));
});
