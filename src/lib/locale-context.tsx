import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { formatMoney } from './commerce';
import {
  LANGUAGES,
  resolveFirebaseLanguageTarget,
  t,
  type SupportedCurrency,
  type SupportedLanguage,
  type TranslationStrings,
} from './i18n';

interface LocaleContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  currency: SupportedCurrency;
  setCurrency: (currency: SupportedCurrency) => void;
  tr: TranslationStrings;
  money: (usdCents: number) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

const LANG_KEY = 'vastra_lang_v1';
const CURR_KEY = 'vastra_curr_v1';
const VALID_LANGS: SupportedLanguage[] = ['en', 'hi', 'fr', 'ar', 'it'];

function getSavedLanguage(): SupportedLanguage | null {
  try {
    const saved = window.localStorage.getItem(LANG_KEY) as SupportedLanguage | null;
    if (saved && VALID_LANGS.includes(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return null;
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [explicitLanguage, setExplicitLanguage] = useState<SupportedLanguage | null>(() => getSavedLanguage());
  const language: SupportedLanguage = explicitLanguage ?? 'en';

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setExplicitLanguage(lang);
    try {
      window.localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, []);

  const [currency, setCurrencyState] = useState<SupportedCurrency>(() => {
    try {
      const saved = window.localStorage.getItem(CURR_KEY) as SupportedCurrency | null;
      if (saved && ['USD', 'INR', 'AUD', 'CAD', 'AED'].includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'USD';
  });

  useEffect(() => {
    const option = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];
    document.documentElement.lang = option.code;
    document.documentElement.dir = option.dir;

    const target = resolveFirebaseLanguageTarget(explicitLanguage);
    void import('./firebase')
      .then((m) => m.applyFirebaseAuthLanguage(target.mode === 'explicit' ? target.languageCode : null))
      .catch(() => undefined);
  }, [language, explicitLanguage]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CURR_KEY, currency);
    } catch {
      // ignore
    }
  }, [currency]);

  const value = useMemo<LocaleContextValue>(
    () => ({
      language,
      setLanguage,
      currency,
      setCurrency: setCurrencyState,
      tr: t(language),
      money: (usdCents: number) => formatMoney(usdCents, currency),
    }),
    [language, setLanguage, currency],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    return {
      language: 'en',
      setLanguage: () => undefined,
      currency: 'USD',
      setCurrency: () => undefined,
      tr: t('en'),
      money: (usdCents: number) => formatMoney(usdCents, 'USD'),
    };
  }
  return ctx;
}
