import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import type { PageRoute } from '../types';

interface FooterProps {
  onNavigate: (route: PageRoute) => void;
}

export function Footer({ onNavigate }: FooterProps) {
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
    <footer className="border-t border-[#DEDAD1] bg-[#F0EEE9] text-[#191817]">
      <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8 lg:px-12 lg:py-20">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <span className="font-display block text-3xl font-medium tracking-[0.26em] text-[#191817]">
              VASTRA
            </span>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#5C5954]">
              Quiet architectural garments cut from natural European fibers—crafted in small seasonal editions for lasting wear.
            </p>

            <form onSubmit={handleSubscribe} className="mt-8 max-w-sm" noValidate>
              <label htmlFor="footer-newsletter" className="block text-xs font-medium tracking-[0.04em] text-[#191817]">
                Seasonal Dispatch
              </label>
              <div className="mt-2 flex border-b border-[#191817]">
                <input
                  id="footer-newsletter"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="min-h-[44px] flex-1 bg-transparent text-sm text-[#191817] placeholder:text-[#767169] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="min-h-[44px] shrink-0 whitespace-nowrap px-4 text-xs font-medium tracking-[0.06em] text-[#191817] transition-opacity hover:opacity-65 disabled:opacity-40"
                >
                  {status === 'loading' ? 'Joining...' : 'Subscribe'}
                </button>
              </div>
              {message && (
                <p
                  role="status"
                  className={`mt-2 text-xs ${status === 'error' ? 'text-[#8B2E2E]' : 'text-[#4A5240]'}`}
                >
                  {message}
                </p>
              )}
            </form>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-8 lg:pl-12">
            <div>
              <h3 className="font-sans text-xs font-semibold tracking-[0.06em] text-[#191817]">
                Wardrobe
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#5C5954]">
                <li>
                  <button type="button" onClick={() => onNavigate('new-arrivals')} className="hover:text-[#191817]">
                    New Arrivals
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('women')} className="hover:text-[#191817]">
                    Women
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('men')} className="hover:text-[#191817]">
                    Men
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('collections')} className="hover:text-[#191817]">
                    Collections
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('sale')} className="hover:text-[#191817]">
                    Seasonal Archive
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-sans text-xs font-semibold tracking-[0.06em] text-[#191817]">
                Client Services
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#5C5954]">
                <li>
                  <button type="button" onClick={() => onNavigate('track-order')} className="hover:text-[#191817]">
                    Track Order
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('size-guide')} className="hover:text-[#191817]">
                    Size Guide
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('shipping-policy')} className="hover:text-[#191817]">
                    Shipping
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('returns-policy')} className="hover:text-[#191817]">
                    Returns &amp; Refunds
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('faqs')} className="hover:text-[#191817]">
                    FAQs
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-sans text-xs font-semibold tracking-[0.06em] text-[#191817]">
                House
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#5C5954]">
                <li>
                  <button type="button" onClick={() => onNavigate('about')} className="hover:text-[#191817]">
                    Our Atelier
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('contact')} className="hover:text-[#191817]">
                    Contact
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('wishlist')} className="hover:text-[#191817]">
                    Wishlist
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('privacy-policy')} className="hover:text-[#191817]">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('terms')} className="hover:text-[#191817]">
                    Terms
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('admin')} className="hover:text-[#191817]">
                    Admin Console
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col items-start justify-between gap-4 border-t border-[#DEDAD1] pt-8 text-xs text-[#5C5954] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} VASTRA. All rights reserved.</p>
          <p>Sandbox checkout active — policy text marked draft pending brand review.</p>
        </div>
      </div>
    </footer>
  );
}
