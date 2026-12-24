import type { ConfirmationResult } from 'firebase/auth';
import { ArrowLeft, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { api, setAuthToken } from '../lib/api';
import { clearPhoneRecaptcha, confirmPhoneOtp, sendPhoneOtp } from '../lib/firebase';
import {
  COUNTRY_DIAL_CODES,
  formatDisplayPhone,
  formatE164,
  isValidSixDigitOtp,
  isValidTenDigitMobile,
  mapPhoneAuthError,
  sanitizeMobileDigits,
  sanitizeOtpDigits,
} from '../lib/phone';
import type { UserProfile } from '../types';

const RECAPTCHA_CONTAINER_ID = 'vastra-phone-recaptcha';
const DEFAULT_COUNTRY_ISO = 'IN';

interface MobileOtpSignInProps {
  onAuthenticated: (user: UserProfile, token: string) => void;
}

export function MobileOtpSignIn({ onAuthenticated }: MobileOtpSignInProps) {
  const [countryIso, setCountryIso] = useState(DEFAULT_COUNTRY_ISO);
  const [localNumber, setLocalNumber] = useState('');
  const [touched, setTouched] = useState(false);

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendSeconds, setResendSeconds] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const sendingRef = useRef(false);

  const selectedCountry =
    COUNTRY_DIAL_CODES.find((c) => c.iso === countryIso) || COUNTRY_DIAL_CODES[0];
  const validPhone = isValidTenDigitMobile(localNumber);
  const e164 = formatE164(selectedCountry.dialCode, localNumber);
  const displayPhone = formatDisplayPhone(selectedCountry.dialCode, localNumber);
  const otpValue = otpDigits.join('');
  const validOtp = isValidSixDigitOtp(otpValue);

  useEffect(() => {
    return () => {
      clearPhoneRecaptcha();
    };
  }, []);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setTimeout(() => {
      setResendSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  useEffect(() => {
    if (step === 'otp') {
      window.setTimeout(() => otpRefs.current[0]?.focus(), 50);
    }
  }, [step]);

  const dispatchOtp = async () => {
    if (sendingRef.current) return;
    setTouched(true);
    setError('');
    setStatusNote('');
    if (!e164) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    sendingRef.current = true;
    setSubmitting(true);
    try {
      const result = await sendPhoneOtp(e164, RECAPTCHA_CONTAINER_ID);
      setConfirmation(result);
      setOtpDigits(['', '', '', '', '', '']);
      setStep('otp');
      setResendSeconds(30);
      setStatusNote(`A 6-digit OTP has been sent to ${displayPhone}.`);
    } catch (err) {
      setError(mapPhoneAuthError(err));
    } finally {
      sendingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSendOtp = (e: FormEvent) => {
    e.preventDefault();
    void dispatchOtp();
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!confirmation) {
      setError('Request an OTP first before verifying.');
      return;
    }
    if (!validOtp) {
      setError('Enter the complete 6-digit OTP.');
      return;
    }

    setSubmitting(true);
    try {
      const idToken = await confirmPhoneOtp(confirmation, otpValue);
      const res = await api.loginWithFirebaseIdToken(idToken);
      clearPhoneRecaptcha();
      setAuthToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(mapPhoneAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (index: number, raw: string) => {
    const cleaned = sanitizeOtpDigits(raw);
    if (!cleaned) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split('');
      setOtpDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < 6; i++) {
          next[i] = chars[i] ?? '';
        }
        return next;
      });
      const focusIdx = Math.min(chars.length, 5);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    const digits = sanitizeOtpDigits(text);
    if (!digits) return;
    e.preventDefault();
    const chars = digits.split('');
    setOtpDigits(Array.from({ length: 6 }, (_, i) => chars[i] ?? ''));
    const focusIdx = Math.min(chars.length, 5);
    otpRefs.current[focusIdx]?.focus();
  };

  const handleChangeNumber = () => {
    clearPhoneRecaptcha();
    setStep('phone');
    setConfirmation(null);
    setOtpDigits(['', '', '', '', '', '']);
    setError('');
    setStatusNote('');
    setResendSeconds(0);
  };

  return (
    <div className="mt-6">
      <div id={RECAPTCHA_CONTAINER_ID} />

      {step === 'phone' ? (
        <form onSubmit={handleSendOtp} className="space-y-4" noValidate>
          <div>
            <label htmlFor="mobile-country" className="block text-xs text-[#A49E95]">
              Country / Dial code
            </label>
            <select
              id="mobile-country"
              value={countryIso}
              onChange={(e) => {
                setCountryIso(e.target.value);
                setError('');
              }}
              className="mt-1.5 h-11 w-full border border-[#262421] bg-[#141413] px-3 text-sm text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
            >
              {COUNTRY_DIAL_CODES.map((c) => (
                <option key={`${c.iso}-${c.dialCode}`} value={c.iso}>
                  {c.name} ({c.dialCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mobile-number" className="block text-xs text-[#A49E95]">
              10-digit mobile number
            </label>
            <div className="mt-1.5 flex">
              <span className="flex h-11 shrink-0 items-center border border-r-0 border-[#262421] bg-[#1C1B19] px-3 font-mono text-xs text-[#C7A683]">
                {selectedCountry.dialCode}
              </span>
              <input
                id="mobile-number"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                required
                value={localNumber}
                onChange={(e) => {
                  setLocalNumber(sanitizeMobileDigits(e.target.value));
                  setError('');
                }}
                onBlur={() => setTouched(true)}
                placeholder="9876543210"
                className="h-11 w-full border border-[#262421] bg-[#141413] px-3 font-mono text-sm tracking-[0.06em] text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px]">
              <span className={touched && !validPhone ? 'text-[#E07A7A]' : 'text-[#8C857A]'}>
                {touched && !validPhone
                  ? 'Enter exactly 10 valid digits (no spaces or country code).'
                  : validPhone
                    ? `OTP will be sent to ${displayPhone}`
                    : 'Enter your 10-digit mobile number without country code.'}
              </span>
              <span className="font-mono tabular-nums text-[#A49E95]">{localNumber.length}/10</span>
            </div>
          </div>

          {error && (
            <p role="alert" className="border border-[#E07A7A]/50 bg-[#261818] p-3 text-xs text-[#F2B8B8]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !validPhone}
            className="flex h-12 w-full items-center justify-center gap-2 bg-[#F5F2EC] text-xs font-medium tracking-[0.08em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:opacity-50"
          >
            <Smartphone className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>{submitting ? 'Sending OTP...' : 'Send 6-digit OTP'}</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-5" noValidate>
          <div className="flex items-start justify-between gap-3 border-b border-[#262421] pb-4">
            <div>
              <p className="text-xs font-medium text-[#F5F2EC]">Enter 6-digit verification code</p>
              <p className="mt-1 text-xs text-[#A49E95]">
                Sent to <span className="font-mono text-[#C7A683]">{displayPhone}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={handleChangeNumber}
              className="inline-flex shrink-0 items-center gap-1 text-xs text-[#A49E95] underline underline-offset-4 hover:text-[#F5F2EC]"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Change</span>
            </button>
          </div>

          {statusNote && (
            <p role="status" className="text-xs text-[#C7A683]">
              {statusNote}
            </p>
          )}

          <div>
            <span className="sr-only">6-digit OTP</span>
            <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  aria-label={`OTP digit ${idx + 1}`}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  className="h-12 w-full border border-[#262421] bg-[#141413] text-center font-mono text-base text-[#F5F2EC] transition-colors focus:border-[#C7A683] focus:outline-none"
                />
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="border border-[#E07A7A]/50 bg-[#261818] p-3 text-xs text-[#F2B8B8]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !validOtp}
            className="h-12 w-full bg-[#F5F2EC] text-xs font-medium tracking-[0.08em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:opacity-50"
          >
            {submitting ? 'Verifying OTP...' : 'Verify & sign in'}
          </button>

          <div className="flex items-center justify-between text-xs text-[#A49E95]">
            <span>Didn&apos;t receive the code?</span>
            {resendSeconds > 0 ? (
              <span className="font-mono tabular-nums text-[#8C857A]">Resend in {resendSeconds}s</span>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void dispatchOtp()}
                className="text-[#C7A683] underline underline-offset-4 hover:text-[#F5F2EC] disabled:opacity-50"
              >
                Resend OTP
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
