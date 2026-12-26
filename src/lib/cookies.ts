export interface CookieConsentState {
  version: number;
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  personalization: boolean;
  updatedAt: string;
}

export interface OptionalCookieChoices {
  preferences: boolean;
  analytics: boolean;
  personalization: boolean;
}

export const COOKIE_CONSENT_VERSION = 1;
export const COOKIE_CONSENT_STORAGE_KEY = 'vastra_cookie_consent_v1';

export function createConsentState(choices: OptionalCookieChoices, nowIso = new Date().toISOString()): CookieConsentState {
  return {
    version: COOKIE_CONSENT_VERSION,
    necessary: true,
    preferences: Boolean(choices.preferences),
    analytics: Boolean(choices.analytics),
    personalization: Boolean(choices.personalization),
    updatedAt: nowIso,
  };
}

export function buildAcceptAllConsent(nowIso?: string): CookieConsentState {
  return createConsentState({ preferences: true, analytics: true, personalization: true }, nowIso);
}

export function buildEssentialOnlyConsent(nowIso?: string): CookieConsentState {
  return createConsentState({ preferences: false, analytics: false, personalization: false }, nowIso);
}

export function parseCookieConsent(raw: string | null | undefined): CookieConsentState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CookieConsentState>;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      parsed.version !== COOKIE_CONSENT_VERSION ||
      typeof parsed.preferences !== 'boolean' ||
      typeof parsed.analytics !== 'boolean' ||
      typeof parsed.personalization !== 'boolean'
    ) {
      return null;
    }
    return {
      version: COOKIE_CONSENT_VERSION,
      necessary: true,
      preferences: parsed.preferences,
      analytics: parsed.analytics,
      personalization: parsed.personalization,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function readCookieConsent(): CookieConsentState | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseCookieConsent(window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveCookieConsent(choices: OptionalCookieChoices): CookieConsentState {
  const next = createConsentState(choices);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(next));
      if (!next.preferences) {
        window.localStorage.removeItem('vastra_recent_v1');
      }
    } catch {
      // ignore storage quota / privacy mode errors
    }
    try {
      const summary = `v${COOKIE_CONSENT_VERSION}:p=${Number(next.preferences)}:a=${Number(next.analytics)}:m=${Number(next.personalization)}`;
      document.cookie = `vastra_consent=${encodeURIComponent(summary)}; path=/; max-age=15552000; SameSite=Lax`;
    } catch {
      // ignore cookie write restriction
    }
  }
  return next;
}
