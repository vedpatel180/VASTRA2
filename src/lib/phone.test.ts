import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatDisplayPhone,
  formatE164,
  isValidSixDigitOtp,
  isValidTenDigitMobile,
  mapPhoneAuthError,
  sanitizeMobileDigits,
  sanitizeOtpDigits,
} from './phone.ts';

test('sanitizeMobileDigits strips non-digits and caps at 10 digits', () => {
  assert.equal(sanitizeMobileDigits('+91 98765-43210'), '9198765432');
  assert.equal(sanitizeMobileDigits('98765-43210'), '9876543210');
  assert.equal(sanitizeMobileDigits('abc123def'), '123');
});

test('isValidTenDigitMobile requires exactly 10 digits and rejects all zeros', () => {
  assert.equal(isValidTenDigitMobile('9876543210'), true);
  assert.equal(isValidTenDigitMobile('4155552671'), true);
  assert.equal(isValidTenDigitMobile('9999999999'), true);
  assert.equal(isValidTenDigitMobile('0000000000'), false);
  assert.equal(isValidTenDigitMobile('123456789'), false);
  assert.equal(isValidTenDigitMobile('12345678901'), false);
  assert.equal(isValidTenDigitMobile(''), false);
});

test('formatE164 validates country dial code and 10-digit mobile number', () => {
  assert.equal(formatE164('+91', '9876543210'), '+919876543210');
  assert.equal(formatE164('+1', '4155552671'), '+14155552671');
  assert.equal(formatE164('+61', '4123456789'), '+614123456789');
  assert.equal(formatE164('+971', '5012345678'), '+9715012345678');
  assert.equal(formatE164('+999', '9876543210'), null);
  assert.equal(formatE164('+91', '12345'), null);
});

test('formatDisplayPhone formats 10-digit number cleanly', () => {
  assert.equal(formatDisplayPhone('+91', '9876543210'), '+91 98765 43210');
});

test('sanitizeOtpDigits and isValidSixDigitOtp enforce 6 numeric digits', () => {
  assert.equal(sanitizeOtpDigits('12 34-5678'), '123456');
  assert.equal(isValidSixDigitOtp('123456'), true);
  assert.equal(isValidSixDigitOtp('12345'), false);
  assert.equal(isValidSixDigitOtp('12345a'), false);
  assert.equal(isValidSixDigitOtp(''), false);
});

test('mapPhoneAuthError translates Firebase phone error codes to clear messages', () => {
  assert.match(mapPhoneAuthError({ code: 'auth/operation-not-allowed' }), /Phone sign-in/i);
  assert.match(mapPhoneAuthError({ code: 'auth/invalid-verification-code' }), /6-digit OTP/i);
  assert.match(mapPhoneAuthError({ code: 'auth/billing-not-enabled' }), /Blaze billing/i);
});
