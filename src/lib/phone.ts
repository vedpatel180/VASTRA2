export interface CountryDialCode {
  iso: string;
  name: string;
  dialCode: string;
}

export const COUNTRY_DIAL_CODES: CountryDialCode[] = [
  { iso: 'IN', name: 'India', dialCode: '+91' },
  { iso: 'US', name: 'United States', dialCode: '+1' },
  { iso: 'CA', name: 'Canada', dialCode: '+1' },
  { iso: 'AU', name: 'Australia', dialCode: '+61' },
  { iso: 'AE', name: 'United Arab Emirates', dialCode: '+971' },
  { iso: 'GB', name: 'United Kingdom', dialCode: '+44' },
  { iso: 'FR', name: 'France', dialCode: '+33' },
  { iso: 'DE', name: 'Germany', dialCode: '+49' },
  { iso: 'IT', name: 'Italy', dialCode: '+39' },
  { iso: 'ES', name: 'Spain', dialCode: '+34' },
  { iso: 'NL', name: 'Netherlands', dialCode: '+31' },
  { iso: 'CH', name: 'Switzerland', dialCode: '+41' },
  { iso: 'SG', name: 'Singapore', dialCode: '+65' },
  { iso: 'JP', name: 'Japan', dialCode: '+81' },
  { iso: 'KR', name: 'South Korea', dialCode: '+82' },
  { iso: 'NZ', name: 'New Zealand', dialCode: '+64' },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '+966' },
  { iso: 'QA', name: 'Qatar', dialCode: '+974' },
  { iso: 'KW', name: 'Kuwait', dialCode: '+965' },
  { iso: 'MY', name: 'Malaysia', dialCode: '+60' },
  { iso: 'ID', name: 'Indonesia', dialCode: '+62' },
  { iso: 'TH', name: 'Thailand', dialCode: '+66' },
  { iso: 'PH', name: 'Philippines', dialCode: '+63' },
  { iso: 'PK', name: 'Pakistan', dialCode: '+92' },
  { iso: 'BD', name: 'Bangladesh', dialCode: '+880' },
  { iso: 'LK', name: 'Sri Lanka', dialCode: '+94' },
  { iso: 'ZA', name: 'South Africa', dialCode: '+27' },
  { iso: 'NG', name: 'Nigeria', dialCode: '+234' },
  { iso: 'BR', name: 'Brazil', dialCode: '+55' },
  { iso: 'MX', name: 'Mexico', dialCode: '+52' },
];

export function sanitizeMobileDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 10);
}

export function isValidTenDigitMobile(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (!/^\d{10}$/.test(digits)) return false;
  if (digits === '0000000000') return false;
  return true;
}

export function isValidCountryDialCode(dialCode: string): boolean {
  return COUNTRY_DIAL_CODES.some((c) => c.dialCode === dialCode);
}

export function formatE164(dialCode: string, localNumber: string): string | null {
  if (!isValidCountryDialCode(dialCode)) return null;
  if (!isValidTenDigitMobile(localNumber)) return null;
  return `${dialCode}${localNumber.replace(/\D/g, '')}`;
}

export function formatDisplayPhone(dialCode: string, localNumber: string): string {
  const digits = localNumber.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${dialCode} ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return `${dialCode} ${digits}`.trim();
}

export function sanitizeOtpDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}

export function isValidSixDigitOtp(raw: string): boolean {
  return /^\d{6}$/.test(raw.trim());
}

export function mapPhoneAuthError(err: unknown): string {
  const raw = err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');

  if (raw === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return 'Enable Phone sign-in in Firebase Console → Authentication → Sign-in method.';
  }
  if (raw === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    return 'Add this domain in Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (raw === 'auth/invalid-phone-number' || msg.includes('invalid-phone-number')) {
    return 'Enter a valid 10-digit mobile number for the selected country.';
  }
  if (raw === 'auth/too-many-requests' || msg.includes('too-many-requests')) {
    return 'Too many OTP requests. Please wait a few minutes and try again.';
  }
  if (raw === 'auth/invalid-verification-code' || msg.includes('invalid-verification-code')) {
    return 'Incorrect 6-digit OTP. Please check the code and try again.';
  }
  if (raw === 'auth/code-expired' || msg.includes('code-expired')) {
    return 'This OTP has expired. Please request a new 6-digit code.';
  }
  if (
    raw === 'auth/billing-not-enabled' ||
    raw === 'auth/quota-exceeded' ||
    msg.includes('billing-not-enabled') ||
    msg.includes('BILLING_NOT_ENABLED') ||
    msg.includes('quota-exceeded')
  ) {
    return 'Real SMS OTP requires Blaze billing on Firebase project vastra-64329. To test for free right now, add a test phone number in Firebase Console → Authentication → Sign-in method → Phone → Phone numbers for testing, or upgrade to Blaze billing.';
  }
  if (raw === 'auth/captcha-check-failed' || msg.includes('captcha-check-failed')) {
    return 'Security verification failed. Please refresh and try again.';
  }
  return msg || 'Mobile verification failed. Please try again.';
}
