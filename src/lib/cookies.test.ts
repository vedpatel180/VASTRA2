import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAcceptAllConsent,
  buildEssentialOnlyConsent,
  COOKIE_CONSENT_VERSION,
  parseCookieConsent,
} from './cookies.ts';

test('buildAcceptAllConsent enables all optional cookie categories with necessary locked true', () => {
  const consent = buildAcceptAllConsent('2026-12-26T00:00:00.000Z');
  assert.equal(consent.version, COOKIE_CONSENT_VERSION);
  assert.equal(consent.necessary, true);
  assert.equal(consent.preferences, true);
  assert.equal(consent.analytics, true);
  assert.equal(consent.personalization, true);
});

test('buildEssentialOnlyConsent keeps necessary true and turns off optional categories', () => {
  const consent = buildEssentialOnlyConsent('2026-12-26T00:00:00.000Z');
  assert.equal(consent.necessary, true);
  assert.equal(consent.preferences, false);
  assert.equal(consent.analytics, false);
  assert.equal(consent.personalization, false);
});

test('parseCookieConsent rejects malformed or mismatched versions and parses valid payloads', () => {
  assert.equal(parseCookieConsent(null), null);
  assert.equal(parseCookieConsent('{bad json'), null);
  assert.equal(parseCookieConsent(JSON.stringify({ version: 99, preferences: true, analytics: true, personalization: true })), null);

  const valid = parseCookieConsent(
    JSON.stringify({
      version: COOKIE_CONSENT_VERSION,
      necessary: false,
      preferences: true,
      analytics: false,
      personalization: false,
      updatedAt: '2026-12-26T00:00:00.000Z',
    }),
  );
  assert.ok(valid);
  assert.equal(valid.necessary, true);
  assert.equal(valid.preferences, true);
  assert.equal(valid.analytics, false);
});
