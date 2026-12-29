import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Globe, Search, ShoppingBag, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CURRENCY_LIST, LANGUAGES, type SupportedCurrency, type SupportedLanguage } from '../lib/i18n';
import { useLocale } from '../lib/locale-context';
import type { PageRoute } from '../types';

interface HeaderProps {
  route: PageRoute;
  cartCount: number;
  wishlistCount: number;
  isSignedIn: boolean;
  onNavigate: (route: PageRoute) => void;
  onOpenSearch: () => void;
  onOpenCart: () => void;
}

export function Header({
  route,
  cartCount,
  wishlistCount,
  isSignedIn,
  onNavigate,
  onOpenSearch,
  onOpenCart,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { language, setLanguage, currency, setCurrency, tr } = useLocale();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems: Array<{ label: string; route: PageRoute }> = [
    { label: tr.navAll, route: 'shop' },
    { label: tr.navWomen, route: 'women' },
    { label: tr.navMen, route: 'men' },
    { label: tr.navCollections, route: 'collections' },
    { label: tr.navAuctions, route: 'auctions' },
    { label: tr.navBattle, route: 'fashion-battle' },
    { label: tr.navSwap, route: 'fashion-swap' },
    { label: tr.navAbout, route: 'about' },
  ];

  const go = (target: PageRoute) => {
    setMenuOpen(false);
    onNavigate(target);
  };

  const isHeroOverlay = route === 'home' && !scrolled;

  return (
    <>
      <header
        className={`sticky top-0 z-40 transition-colors duration-200 ${
          isHeroOverlay
            ? 'border-b border-transparent bg-[#0C0C0B]/88 backdrop-blur-sm'
            : 'border-b border-[#262421] bg-[#0C0C0B]/96 backdrop-blur-md'
        }`}
      >
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:gap-5 sm:px-6 lg:gap-4 lg:px-6 xl:gap-8 xl:px-14">
          {/* Zone 1: Single-element serif wordmark in muted bronze */}
          <button
            type="button"
            onClick={() => go('home')}
            className="font-display shrink-0 whitespace-nowrap text-[20px] font-medium tracking-[0.06em] text-[#C7A683] transition-opacity hover:opacity-80 sm:text-[23px]"
            aria-label="VASTRA Home"
          >
            VASTRA
          </button>

          {/* Zone 2: Minimal centered single-line navigation links */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-3 lg:flex xl:gap-5">
            {navItems.map((item) => (
              <button
                key={item.route}
                type="button"
                data-active={
                  route === item.route ||
                  (item.route === 'fashion-battle' && route === 'battle-arena') ||
                  (item.route === 'fashion-swap' && route === 'swap-detail')
                }
                onClick={() => go(item.route)}
                className="nav-link-underline shrink-0 whitespace-nowrap text-[12px] font-normal tracking-[0.02em] text-[#A49E95] transition-colors hover:text-[#F5F2EC] data-[active=true]:text-[#F5F2EC] xl:text-[13px]"
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Search + inline Language & Currency + Account, Bag & Drawer trigger */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3 lg:gap-2 xl:gap-4">
            <button
              type="button"
              onClick={onOpenSearch}
              className="flex h-10 items-center gap-2 px-1.5 text-[13px] text-[#F5F2EC]/90 transition-colors hover:text-[#C7A683]"
              aria-label="Search catalog"
            >
              <Search className="h-[16px] w-[16px]" strokeWidth={1.5} />
              <span className="hidden whitespace-nowrap xl:inline">{tr.searchLabel}</span>
            </button>

            {/* Language & Currency selectors right beside Search (tablets and wide desktop; in drawer at mobile/lg) */}
            <div className="hidden items-center gap-1.5 border-l border-[#262421] pl-3 sm:flex lg:hidden xl:flex rtl:border-l-0 rtl:border-r rtl:pl-0 rtl:pr-3">
              <div className="relative flex items-center">
                <Globe
                  className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[#C7A683] rtl:left-auto rtl:right-2"
                  strokeWidth={1.4}
                  aria-hidden="true"
                />
                <select
                  id="header-language-select"
                  aria-label="Select language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                  className="h-8 cursor-pointer appearance-none border border-[#262421] bg-[#141413]/90 py-0 pl-7 pr-6 text-[11px] font-medium tracking-[0.03em] text-[#F5F2EC] transition-colors hover:border-[#C7A683]/60 focus:border-[#C7A683] focus:outline-none rtl:pl-6 rtl:pr-7"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code} className="bg-[#141413] text-[#F5F2EC]">
                      {l.nativeLabel}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-1.5 h-3 w-3 text-[#A49E95] rtl:right-auto rtl:left-1.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </div>

              <div className="relative flex items-center">
                <select
                  id="header-currency-select"
                  aria-label="Select currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                  className="h-8 cursor-pointer appearance-none border border-[#262421] bg-[#141413]/90 py-0 pl-2.5 pr-6 text-[11px] font-medium tabular-nums tracking-[0.04em] text-[#F5F2EC] transition-colors hover:border-[#C7A683]/60 focus:border-[#C7A683] focus:outline-none rtl:pl-6 rtl:pr-2.5"
                >
                  {CURRENCY_LIST.map((c) => (
                    <option key={c.code} value={c.code} className="bg-[#141413] text-[#F5F2EC]">
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-1.5 h-3 w-3 text-[#A49E95] rtl:right-auto rtl:left-1.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => go('account')}
              className="flex h-10 w-9 shrink-0 items-center justify-center text-[#F5F2EC]/90 transition-colors hover:text-[#C7A683]"
              aria-label={isSignedIn ? 'Open account dashboard' : 'Sign in or create account'}
            >
              <User className="h-[16px] w-[16px]" strokeWidth={1.5} />
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              className="relative flex h-10 shrink-0 items-center gap-1.5 px-1.5 text-[#F5F2EC] transition-colors hover:text-[#C7A683]"
              aria-label={`Open shopping bag (${cartCount} items)`}
            >
              <ShoppingBag className="h-[17px] w-[17px]" strokeWidth={1.6} />
              <span className="text-[11px] font-medium tabular-nums text-[#C7A683]">
                {cartCount}
              </span>
            </button>

            {/* Signature minimalist two-line menu toggle (desktop & mobile) */}
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex h-10 w-9 shrink-0 flex-col items-end justify-center gap-[6px] text-[#F5F2EC] transition-colors hover:text-[#C7A683]"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? (
                <X className="h-[18px] w-[18px]" strokeWidth={1.4} />
              ) : (
                <>
                  <span className="block h-[1px] w-[18px] bg-current" />
                  <span className="block h-[1px] w-[14px] bg-current" />
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Slide-over editorial atelier menu drawer (desktop & mobile) */}
      <AnimatePresence>
        {menuOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMenuOpen(false)}
              className="absolute inset-0 bg-black/65 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Atelier menu"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-full max-w-sm flex-col overflow-y-auto border-l border-[#262421] bg-[#141413] p-6 text-[#F5F2EC] sm:p-8"
            >
              <div>
                <div className="flex items-center justify-between border-b border-[#262421] pb-5">
                  <span className="font-display text-xl tracking-[0.06em] text-[#C7A683]">
                    VASTRA
                  </span>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label="Close menu"
                    className="flex h-10 w-10 items-center justify-center text-[#F5F2EC] transition-colors hover:bg-[#1C1B19]"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>

                <nav aria-label="Menu navigation" className="mt-6 flex flex-col divide-y divide-[#262421]">
                  {[
                    ...navItems,
                    { label: tr.heroSecondaryCta, route: 'new-arrivals' as PageRoute },
                    { label: 'Seasonal Archive', route: 'sale' as PageRoute },
                    { label: `Wishlist (${wishlistCount})`, route: 'wishlist' as PageRoute },
                    { label: 'My Wardrobe', route: 'wardrobe' as PageRoute },
                    { label: 'Track Order', route: 'track-order' as PageRoute },
                    { label: 'Account', route: 'account' as PageRoute },
                    { label: 'Admin Console', route: 'admin' as PageRoute },
                  ].map((item) => (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => go(item.route)}
                      className="flex min-h-[46px] items-center justify-between py-2 text-left text-sm font-normal text-[#F5F2EC] transition-colors hover:text-[#C7A683]"
                    >
                      <span>{item.label}</span>
                      <span aria-hidden="true" className="text-[#A49E95] rtl:rotate-180">
                        →
                      </span>
                    </button>
                  ))}
                </nav>

                {/* Locale selectors inside drawer when inline header controls are hidden (mobile & lg) */}
                <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#262421] pt-5 sm:hidden lg:grid xl:hidden">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[10px] uppercase tracking-[0.12em] text-[#A49E95]">
                      Language
                    </span>
                    <select
                      aria-label="Select language in menu"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                      className="h-9 border border-[#262421] bg-[#0C0C0B] px-2.5 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code} className="bg-[#141413] text-[#F5F2EC]">
                          {l.nativeLabel}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[10px] uppercase tracking-[0.12em] text-[#A49E95]">
                      Currency
                    </span>
                    <select
                      aria-label="Select currency in menu"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                      className="h-9 border border-[#262421] bg-[#0C0C0B] px-2.5 text-xs tabular-nums text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
                    >
                      {CURRENCY_LIST.map((c) => (
                        <option key={c.code} value={c.code} className="bg-[#141413] text-[#F5F2EC]">
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
