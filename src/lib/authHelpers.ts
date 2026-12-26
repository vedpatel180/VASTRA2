export function getFirebaseAuthErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code.toLowerCase();
  }
  const msg = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
  return match ? match[1].toLowerCase() : '';
}

export function shouldFallbackToRedirect(errorCode: string, isIframe: boolean): boolean {
  if (isIframe) return false;
  return errorCode === 'auth/popup-blocked' || errorCode === 'auth/operation-not-supported-in-this-environment';
}

export function formatGoogleAuthError(error: unknown, isIframe: boolean = false): string {
  const code = getFirebaseAuthErrorCode(error);
  switch (code) {
    case 'auth/popup-blocked':
      return isIframe
        ? 'Your browser blocked the Google sign-in popup inside the preview. Open the site in a new tab or allow popups, or sign in with Email / Mobile OTP.'
        : 'Your browser blocked the Google sign-in popup. Allow popups for this site and try again, or sign in with Email / Mobile OTP.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled before finishing. Please try again.';
    case 'auth/unauthorized-domain':
      return 'Add this domain in Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Enable Google Sign-In in Firebase Console → Authentication → Sign-in method.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google sign-in. Check your connection and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using another sign-in method.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : 'Google sign-in could not be completed. Please try again.';
  }
}
