import { Cookie, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CookieConsentState, OptionalCookieChoices } from '../lib/cookies';
import type { PageRoute } from '../types';

interface CookieConsentProps {
  consent: CookieConsentState | null;
  preferencesOpen: boolean;
  onOpenPreferences: () => void;
  onClosePreferences: () => void;
  onAcceptAll: () => void;
  onRejectOptional: () => void;
  onSavePreferences: (choices: OptionalCookieChoices) => void;
  onNavigate: (route: PageRoute) => void;
}

export function CookieConsent({
  consent,
  preferencesOpen,
  onOpenPreferences,
  onClosePreferences,
  onAcceptAll,
  onRejectOptional,
  onSavePreferences,
  onNavigate,
}: CookieConsentProps) {
  const [preferences, setPreferences] = useState(consent?.preferences ?? true);
  const [analytics, setAnalytics] = useState(consent?.analytics ?? false);
  const [personalization, setPersonalization] = useState(consent?.personalization ?? false);

  useEffect(() => {
    if (!preferencesOpen) return;
    setPreferences(consent?.preferences ?? true);
    setAnalytics(consent?.analytics ?? true);
    setPersonalization(consent?.personalization ?? false);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClosePreferences();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [preferencesOpen, consent, onClosePreferences]);

  const showBanner = consent === null && !preferencesOpen;

  return (
    <>
      {showBanner && (
        <aside
          aria-label="Cookie consent"
          className="fixed bottom-4 left-4 right-4 z-40 border border-[#262421] bg-[#141413]/96 p-5 text-[#F5F2EC] shadow-[0_24px_60px_rgba(0,0,0,0.65)] backdrop-blur-md sm:bottom-6 sm:left-6 sm:right-auto sm:max-w-[500px]"
        >
          <div className="flex items-start gap-3">
            <Cookie className="mt-0.5 h-4 w-4 shrink-0 text-[#C7A683]" strokeWidth={1.5} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium tracking-[0.06em] text-[#F5F2EC]">
                Cookies &amp; privacy
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A49E95]">
                VASTRA uses strictly necessary cookies for your shopping bag and account security, plus optional cookies for preferences, analytics, and curated recommendations.{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('privacy-policy')}
                  className="text-[#F5F2EC] underline decoration-[#C7A683]/60 underline-offset-4 hover:text-[#C7A683]"
                >
                  Privacy policy
                </button>
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onAcceptAll}
                  className="h-9 bg-[#F5F2EC] px-4 text-xs font-medium tracking-[0.04em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC]"
                >
                  Accept all
                </button>
                <button
                  type="button"
                  onClick={onRejectOptional}
                  className="h-9 border border-[#262421] px-4 text-xs font-medium tracking-[0.04em] text-[#F5F2EC] transition-colors hover:border-[#C7A683]"
                >
                  Reject optional
                </button>
                <button
                  type="button"
                  onClick={onOpenPreferences}
                  className="inline-flex h-9 items-center gap-1.5 px-2 text-xs text-[#A49E95] underline decoration-[#262421] underline-offset-4 transition-colors hover:text-[#F5F2EC] hover:decoration-[#C7A683]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Manage preferences</span>
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {preferencesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cookie preferences"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-lg border border-[#262421] bg-[#141413] p-6 text-[#F5F2EC] shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-[#262421] pb-4">
              <div>
                <p className="text-[11px] tracking-[0.08em] text-[#C7A683]">Privacy Center</p>
                <h2 className="font-display mt-1 text-2xl font-normal text-[#F5F2EC]">
                  Cookie preferences
                </h2>
              </div>
              <button
                type="button"
                onClick={onClosePreferences}
                aria-label="Close cookie preferences"
                className="flex h-9 w-9 shrink-0 items-center justify-center text-[#A49E95] transition-colors hover:bg-[#1C1B19] hover:text-[#F5F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-[#A49E95]">
              Choose how VASTRA stores local data and cookies. Strictly necessary storage stays active to preserve your shopping bag, currency selection, and secure sign-in sessions.
            </p>

            <div className="mt-5 divide-y divide-[#262421] border-y border-[#262421]">
              <div className="flex items-start justify-between gap-4 py-4">
                <div>
                  <p className="text-xs font-medium text-[#F5F2EC]">Strictly necessary</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#A49E95]">
                    Required for cart items, checkout security, language, and currency conversion.
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-medium tracking-[0.04em] text-[#C7A683]">
                  Always active
                </span>
              </div>

              <label className="flex cursor-pointer items-start justify-between gap-4 py-4">
                <div>
                  <span className="block text-xs font-medium text-[#F5F2EC]">Preferences &amp; history</span>
                  <span className="mt-1 block text-xs leading-relaxed text-[#A49E95]">
                    Remembers recently viewed pieces and preferred catalog filters across visits.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences}
                  onChange={(e) => setPreferences(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#C7A683]"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 py-4">
                <div>
                  <span className="block text-xs font-medium text-[#F5F2EC]">Analytics &amp; performance</span>
                  <span className="mt-1 block text-xs leading-relaxed text-[#A49E95]">
                    Helps measure site performance and storefront discovery via Firebase Analytics.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#C7A683]"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 py-4">
                <div>
                  <span className="block text-xs font-medium text-[#F5F2EC]">Editorial personalization</span>
                  <span className="mt-1 block text-xs leading-relaxed text-[#A49E95]">
                    Tailors seasonal lookbook highlights and styling suggestions to your browsing.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={personalization}
                  onChange={(e) => setPersonalization(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#C7A683]"
                />
              </label>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={onRejectOptional}
                className="h-10 border border-[#262421] px-4 text-xs font-medium text-[#F5F2EC] transition-colors hover:border-[#C7A683]"
              >
                Reject optional
              </button>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => onSavePreferences({ preferences, analytics, personalization })}
                  className="h-10 border border-[#C7A683] px-4 text-xs font-medium text-[#C7A683] transition-colors hover:bg-[#C7A683]/10"
                >
                  Save preferences
                </button>
                <button
                  type="button"
                  onClick={onAcceptAll}
                  className="h-10 bg-[#F5F2EC] px-5 text-xs font-medium text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC]"
                >
                  Accept all
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
