import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const rules = fs.readFileSync('firestore.rules', 'utf8');

test('firestore.rules declares rules_version 2 and default-deny catch-all', () => {
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules covers all blueprint paths with strict ownership and no blanket reads', () => {
  for (const path of [
    '/test/connection',
    '/admins/{adminId}',
    '/users/{userId}/aiConsents/{consentId}',
    '/users/{userId}/wardrobeItems/{itemId}',
    '/battles/{battleId}',
    '/battleEntries/{entryId}',
    '/battleVotes/{voteId}',
    '/battleResults/{resultId}',
    '/userRewards/{rewardId}',
    '/swapListings/{listingId}',
    '/swapRequests/{requestId}',
    '/swapMessages/{messageId}',
    '/swapTransactions/{txId}',
    '/swapReviews/{reviewId}',
    '/notifications/{notificationId}',
    '/reports/{reportId}',
  ]) {
    assert.ok(rules.includes(path), `Missing rule block for ${path}`);
  }
  assert.equal(/allow\s+list:\s*if\s*isSignedIn\(\)\s*;/.test(rules), false);
  assert.equal(/allow\s+read:\s*if\s*isSignedIn\(\)\s*;/.test(rules), false);
});

test('firestore.rules blocks unverified email spoofing, shadow fields, and admin self-escalation', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /match \/admins\/\{adminId\}[\s\S]*allow list, create, update, delete: if false;/);
});

test('firestore.rules keeps aiConsents immutable and guards wardrobeItems immutable fields', () => {
  assert.match(rules, /aiConsents[\s\S]*allow update: if false;/);
  assert.match(rules, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(rules, /incoming\(\)\.detectedType == existing\(\)\.detectedType/);
  assert.match(rules, /incoming\(\)\.detectedColorName == existing\(\)\.detectedColorName/);
  assert.match(rules, /isValidWardrobeItem\(incoming\(\), userId\)/);
});

test('firestore.rules protects battleVotes, battleResults, userRewards, swapMessages, and reports', () => {
  assert.match(rules, /match \/battleVotes\/\{voteId\}[\s\S]*allow create, update, delete: if false;/);
  assert.match(rules, /match \/battleResults\/\{resultId\}[\s\S]*allow create, update, delete: if false;/);
  assert.match(rules, /match \/userRewards\/\{rewardId\}[\s\S]*allow create, update, delete: if false;/);
  assert.match(rules, /match \/swapMessages\/\{messageId\}[\s\S]*request\.auth\.uid in existing\(\)\.participantIds/);
  assert.match(rules, /match \/reports\/\{reportId\}[\s\S]*allow get, list: if isAdmin\(\);/);
});
