import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { CURRENCY_LIST, LANGUAGES, type SupportedCurrency, type SupportedLanguage } from '../lib/i18n';
import { useLocale } from '../lib/locale-context';
import type { PageRoute } from '../types';

interface FooterProps {
  onNavigate: (route: PageRoute) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { language, setLanguage, currency, setCurrency, tr } = useLocale();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus('loading');
    setMessage('');
    try {
      await api.subscribeNewsletter(email.trim());
      setStatus('success');
      setMessage('Thank you. You are subscribed to seasonal dispatches.');
      setEmail('');
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Unable to subscribe right now.');
    }
  };

  return (
    <footer className="border-t border-[#262421] bg-[#141413] text-[#F5F2EC]">
      <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8 lg:px-14 lg:py-20">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <span className="font-display block text-3xl font-medium tracking-[0.06em] text-[#C7A683]">
              VASTRA
            </span>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#A49E95]">
              {tr.footerTagline}
            </p>

            <form onSubmit={handleSubscribe} className="mt-8 max-w-sm" noValidate>
              <label htmlFor="footer-newsletter" className="block text-xs font-medium tracking-[0.04em] text-[#F5F2EC]">
                {tr.newsletterTitle}
              </label>
              <div className="mt-2 flex border-b border-[#C7A683]/60 focus-within:border-[#C7A683]">
                <input
                  id="footer-newsletter"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="min-h-[44px] flex-1 bg-transparent text-sm text-[#F5F2EC] placeholder:text-[#8C857A] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="min-h-[44px] shrink-0 whitespace-nowrap px-4 text-xs font-medium tracking-[0.06em] text-[#C7A683] transition-opacity hover:opacity-75 disabled:opacity-40"
                >
                  {status === 'loading' ? 'Joining...' : tr.subscribe}
                </button>
              </div>
              {message && (
                <p
                  role="status"
                  className={`mt-2 text-xs ${status === 'error' ? 'text-[#E07A7A]' : 'text-[#C7A683]'}`}
                >
                  {message}
                </p>
              )}
            </form>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-8 lg:pl-12">
            <div>
              <h3 className="font-sans text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">
                Wardrobe
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#A49E95]">
                <li>
                  <button type="button" onClick={() => onNavigate('new-arrivals')} className="hover:text-[#F5F2EC]">
                    {tr.heroSecondaryCta}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('women')} className="hover:text-[#F5F2EC]">
                    {tr.navWomen}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('men')} className="hover:text-[#F5F2EC]">
                    {tr.navMen}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('collections')} className="hover:text-[#F5F2EC]">
                    {tr.navCollections}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('sale')} className="hover:text-[#F5F2EC]">
                    Seasonal Archive
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-sans text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">
                Client Services
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#A49E95]">
                <li>
                  <button type="button" onClick={() => onNavigate('track-order')} className="hover:text-[#F5F2EC]">
                    Track Order
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('size-guide')} className="hover:text-[#F5F2EC]">
                    Size Guide
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('shipping-policy')} className="hover:text-[#F5F2EC]">
                    Shipping
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('returns-policy')} className="hover:text-[#F5F2EC]">
                    Returns &amp; Refunds
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('faqs')} className="hover:text-[#F5F2EC]">
                    FAQs
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-sans text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">
                House
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#A49E95]">
                <li>
                  <button type="button" onClick={() => onNavigate('about')} className="hover:text-[#F5F2EC]">
                    Our Atelier
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('contact')} className="hover:text-[#F5F2EC]">
                    Contact
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('wishlist')} className="hover:text-[#F5F2EC]">
                    Wishlist
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('privacy-policy')} className="hover:text-[#F5F2EC]">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('terms')} className="hover:text-[#F5F2EC]">
                    Terms
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('admin')} className="hover:text-[#F5F2EC]">
                    Admin Console
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Language & Currency Bar */}
        <div className="mt-14 flex flex-col gap-6 border-t border-[#262421] pt-8 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-end gap-4">
            <label className="block text-xs text-[#A49E95]">
              <span>{tr.language}</span>
              <select
                id="footer-language-select"
                aria-label="Select language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="mt-1.5 block h-10 min-w-[150px] border border-[#262421] bg-[#0C0C0B] px-3 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel} — {l.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs text-[#A49E95]">
              <span>{tr.currency}</span>
              <select
                id="footer-currency-select"
                aria-label="Select currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="mt-1.5 block h-10 min-w-[190px] border border-[#262421] bg-[#0C0C0B] px-3 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
              >
                {CURRENCY_LIST.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="text-xs text-[#A49E95] sm:text-right">
            <p>© {new Date().getFullYear()} VASTRA. All rights reserved.</p>
            <p className="mt-1">Display prices convert from USD base at reference rates; sandbox checkout active.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}

