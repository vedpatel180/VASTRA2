import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useState } from 'react';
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
  const { language, setLanguage, currency, setCurrency, tr } = useLocale();

  const navItems: Array<{ label: string; route: PageRoute }> = [
    { label: tr.navShop, route: 'shop' },
    { label: tr.navWomen, route: 'women' },
    { label: tr.navMen, route: 'men' },
    { label: tr.navCollections, route: 'collections' },
    { label: tr.navAbout, route: 'about' },
  ];

  const go = (target: PageRoute) => {
    setMenuOpen(false);
    onNavigate(target);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#2B2925] bg-[#0E0D0C]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-6 sm:px-8 lg:gap-8 lg:px-12">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="font-display shrink-0 whitespace-nowrap text-lg font-medium tracking-[0.2em] text-[#F2EFE9] transition-opacity hover:opacity-75 sm:text-2xl sm:tracking-[0.26em]"
          aria-label="VASTRA Home"
        >
          VASTRA
        </button>

        {/* Zone 2: Five concise single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              data-active={route === item.route}
              onClick={() => go(item.route)}
              className="nav-link-underline shrink-0 whitespace-nowrap text-[13px] font-medium tracking-[0.04em] text-[#A6A096] transition-colors hover:text-[#F2EFE9] data-[active=true]:text-[#F2EFE9]"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Compact functional commerce controls (Bag as primary action) */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex h-10 w-9 shrink-0 items-center justify-center text-[#F2EFE9] transition-colors hover:bg-[#1E1C19] sm:w-10"
            aria-label="Search catalog"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={() => go('account')}
            className="flex h-10 w-9 shrink-0 items-center justify-center text-[#F2EFE9] transition-colors hover:bg-[#1E1C19] sm:w-10"
            aria-label={isSignedIn ? 'Open account dashboard' : 'Sign in or create account'}
          >
            <User className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap bg-[#F2EFE9] px-3 text-xs font-medium tracking-[0.05em] text-[#0E0D0C] transition-colors hover:bg-[#DDD7CC] sm:gap-2 sm:px-4 sm:tracking-[0.06em]"
            aria-label={`Open shopping bag (${cartCount} items)`}
          >
            <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span className="hidden tabular-nums sm:inline">
              {tr.bag} ({cartCount})
            </span>
            <span className="tabular-nums sm:hidden">{cartCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex h-10 w-9 shrink-0 items-center justify-center text-[#F2EFE9] hover:bg-[#1E1C19] md:hidden"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-5 w-5" strokeWidth={1.5} /> : <Menu className="h-5 w-5" strokeWidth={1.5} />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-[#2B2925] bg-[#161513] px-4 py-4 md:hidden"
        >
          <div className="flex flex-col divide-y divide-[#2B2925]">
            {[
              ...navItems,
              { label: tr.heroSecondaryCta, route: 'new-arrivals' as PageRoute },
              { label: 'Sale', route: 'sale' as PageRoute },
              { label: `Wishlist (${wishlistCount})`, route: 'wishlist' as PageRoute },
              { label: 'Track Order', route: 'track-order' as PageRoute },
              { label: 'Admin Console', route: 'admin' as PageRoute },
            ].map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => go(item.route)}
                className="flex min-h-[44px] items-center justify-between py-2 text-left text-sm font-medium text-[#F2EFE9]"
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#2B2925] pt-4">
            <label className="block text-[11px] text-[#A6A096]">
              <span>{tr.language}</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="mt-1 h-10 w-full border border-[#2B2925] bg-[#0E0D0C] px-2.5 text-xs text-[#F2EFE9]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-[#A6A096]">
              <span>{tr.currency}</span>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="mt-1 h-10 w-full border border-[#2B2925] bg-[#0E0D0C] px-2.5 text-xs text-[#F2EFE9]"
              >
                {CURRENCY_LIST.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </nav>
      )}
    </header>
  );
}

