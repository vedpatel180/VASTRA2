import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { formatMoney } from './commerce';
import {
  LANGUAGES,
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

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_KEY) as SupportedLanguage | null;
      if (saved && ['en', 'hi', 'fr', 'ar'].includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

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
    try {
      window.localStorage.setItem(LANG_KEY, language);
    } catch {
      // ignore
    }
    const option = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];
    document.documentElement.lang = option.code;
    document.documentElement.dir = option.dir;
  }, [language]);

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
      setLanguage: setLanguageState,
      currency,
      setCurrency: setCurrencyState,
      tr: t(language),
      money: (usdCents: number) => formatMoney(usdCents, currency),
    }),
    [language, currency],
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
