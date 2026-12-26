import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type ConfirmationResult,
} from 'firebase/auth';
import { getFirebaseAuthErrorCode, shouldFallbackToRedirect } from './authHelpers';

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() || 'AIzaSyA-TZaSPZdCRYDSV9UdbhyxiI2WX6FHax4',
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() || 'vastra-64329.firebaseapp.com',
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim() || 'vastra-64329',
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim() || 'vastra-64329.firebasestorage.app',
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined)?.trim() || '766259689326',
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim() || '1:766259689326:web:a70fd62a3f07f44044337f',
  measurementId: (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined)?.trim() || 'G-147DFFM0DK',
};

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function applyFirebaseAuthLanguage(languageCode?: string | null): void {
  const trimmed = languageCode?.trim();
  if (!trimmed) {
    firebaseAuth.useDeviceLanguage();
    return;
  }
  firebaseAuth.languageCode = trimmed;
}

if (typeof window !== 'undefined') {
  applyFirebaseAuthLanguage();
}

let analyticsInstance: Analytics | null = null;
let recaptchaVerifier: RecaptchaVerifier | null = null;

export async function initFirebaseAnalytics(): Promise<Analytics | null> {
  if (typeof window === 'undefined') return null;
  if (analyticsInstance) return analyticsInstance;
  try {
    const supported = await isSupported();
    if (supported) {
      analyticsInstance = getAnalytics(firebaseApp);
    }
  } catch {
    // Gracefully skip analytics in restricted/headless environments
  }
  return analyticsInstance;
}

const GOOGLE_REDIRECT_FLAG = 'vastra_google_redirect_pending';

export function isInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function hasPendingGoogleRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(GOOGLE_REDIRECT_FLAG) === '1';
  } catch {
    return false;
  }
}

/**
 * Attempts popup-based Google Sign-In first (preferred for embedded previews).
 * On standalone deployments (e.g. Vercel), automatically falls back to
 * redirect-based Google Sign-In if the browser blocks popups.
 * Returns null when a redirect navigation has been initiated.
 */
export async function signInWithGoogleForIdToken(): Promise<string | null> {
  try {
    const credential = await signInWithPopup(firebaseAuth, googleProvider);
    return credential.user.getIdToken();
  } catch (err) {
    const code = getFirebaseAuthErrorCode(err);
    if (shouldFallbackToRedirect(code, isInsideIframe())) {
      try {
        window.sessionStorage.setItem(GOOGLE_REDIRECT_FLAG, '1');
      } catch {
        // ignore storage errors
      }
      await signInWithRedirect(firebaseAuth, googleProvider);
      return null;
    }
    throw err;
  }
}

let pendingRedirectPromise: Promise<string | null> | null = null;

export function consumeGoogleRedirectIdToken(): Promise<string | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (pendingRedirectPromise) return pendingRedirectPromise;
  if (!hasPendingGoogleRedirect()) return Promise.resolve(null);
  try {
    window.sessionStorage.removeItem(GOOGLE_REDIRECT_FLAG);
  } catch {
    // ignore storage errors
  }
  pendingRedirectPromise = getRedirectResult(firebaseAuth).then((result) => {
    if (!result?.user) return null;
    return result.user.getIdToken();
  });
  return pendingRedirectPromise;
}

let recaptchaWrapperEl: HTMLDivElement | null = null;

export function clearPhoneRecaptcha(): void {
  if (recaptchaVerifier) {
    try {
      recaptchaVerifier.clear();
    } catch {
      // ignore if container was already unmounted
    }
    recaptchaVerifier = null;
  }
  if (recaptchaWrapperEl) {
    recaptchaWrapperEl.remove();
    recaptchaWrapperEl = null;
  }
}

export async function sendPhoneOtp(e164Phone: string, containerId: string): Promise<ConfirmationResult> {
  clearPhoneRecaptcha();
  const host = document.getElementById(containerId);
  if (!host) {
    throw new Error('Verification container is not ready. Please try again.');
  }
  // Remove any leftover nodes from prior attempts and mount RecaptchaVerifier on a brand-new element
  host.innerHTML = '';
  const mountEl = document.createElement('div');
  host.appendChild(mountEl);
  recaptchaWrapperEl = mountEl;

  recaptchaVerifier = new RecaptchaVerifier(firebaseAuth, mountEl, {
    size: 'invisible',
    'expired-callback': () => {
      clearPhoneRecaptcha();
    },
    'error-callback': () => {
      clearPhoneRecaptcha();
    },
  });
  try {
    return await signInWithPhoneNumber(firebaseAuth, e164Phone, recaptchaVerifier);
  } catch (err) {
    clearPhoneRecaptcha();
    throw err;
  }
}

export async function confirmPhoneOtp(confirmation: ConfirmationResult, otp: string): Promise<string> {
  const credential = await confirmation.confirm(otp);
  return credential.user.getIdToken();
}

export async function signOutFirebase(): Promise<void> {
  clearPhoneRecaptcha();
  try {
    await signOut(firebaseAuth);
  } catch {
    // ignore sign-out errors if user was not signed in via Firebase
  }
}
