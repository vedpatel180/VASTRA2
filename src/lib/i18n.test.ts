import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, resolveFirebaseLanguageTarget, t } from './i18n';

test('LANGUAGES includes Italian alongside English, Hindi, French, and Arabic', () => {
  const codes = LANGUAGES.map((l) => l.code);
  assert.ok(codes.includes('it'));
  assert.ok(codes.includes('en'));
  assert.ok(codes.includes('hi'));
  assert.ok(codes.includes('fr'));
  assert.ok(codes.includes('ar'));
  assert.equal(LANGUAGES.find((l) => l.code === 'ar')?.dir, 'rtl');
  assert.equal(LANGUAGES.find((l) => l.code === 'it')?.dir, 'ltr');
});

test('t returns Italian copy for language code it', () => {
  const itCopy = t('it');
  assert.equal(itCopy.heroCta, 'Scopri la collezione');
  assert.equal(itCopy.shoppingBag, 'Borsa');
});

test('resolveFirebaseLanguageTarget distinguishes explicit language from device preference', () => {
  assert.deepEqual(resolveFirebaseLanguageTarget('it'), { mode: 'explicit', languageCode: 'it' });
  assert.deepEqual(resolveFirebaseLanguageTarget(null), { mode: 'device' });
  assert.deepEqual(resolveFirebaseLanguageTarget(undefined), { mode: 'device' });
});
