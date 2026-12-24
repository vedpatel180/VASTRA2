import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { filterAndSortProducts } from '../lib/commerce';
import { useLocale } from '../lib/locale-context';
import type { Product } from '../types';
import { ProductImage } from './ProductImage';

interface SearchOverlayProps {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onSubmitQuery: (query: string) => void;
}

const SUGGESTIONS = ['Cashmere', 'Silk shirt', 'Olive trench', 'Linen blazer', 'Trousers', 'Evening'];

export function SearchOverlay({
  open,
  products,
  onClose,
  onSelectProduct,
  onSubmitQuery,
}: SearchOverlayProps) {
  const { money, tr } = useLocale();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const matches = useMemo(
    () => filterAndSortProducts(products, { query, sort: 'featured' }).slice(0, 6),
    [products, query],
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search VASTRA catalog"
      className="fixed inset-0 z-50 flex flex-col bg-[#0E0D0C]/98 text-[#F2EFE9] backdrop-blur-sm"
    >
      <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-8">
        <div className="flex items-center justify-between gap-4 border-b border-[#C7B08B]/60 pb-4">
          <Search className="h-5 w-5 shrink-0 text-[#A6A096]" strokeWidth={1.5} />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onSubmitQuery(query);
                onClose();
              }
            }}
            placeholder={tr.searchPlaceholder}
            className="w-full bg-transparent text-lg text-[#F2EFE9] placeholder:text-[#8C857A] focus:outline-none sm:text-xl"
            aria-label="Search products"
          />
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center text-[#F2EFE9] hover:bg-[#1E1C19]"
            aria-label="Close search"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#A6A096]">
          <span>Suggested:</span>
          {SUGGESTIONS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQuery(term)}
              className="text-[#F2EFE9] underline decoration-[#2B2925] underline-offset-4 transition-colors hover:decoration-[#C7B08B]"
            >
              {term}
            </button>
          ))}
        </div>

        <div className="mt-10 max-h-[65vh] overflow-y-auto pb-8">
          {matches.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#A6A096]">
              No pieces matched &ldquo;{query}&rdquo;. Try searching for cashmere, silk, linen, or trench.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {matches.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => {
                    onSelectProduct(product);
                    onClose();
                  }}
                  className="group flex items-center gap-4 border-b border-[#2B2925] pb-4 text-left transition-colors hover:border-[#C7B08B]"
                >
                  <div className="h-24 w-[72px] shrink-0 overflow-hidden bg-[#161513]">
                    <ProductImage
                      src={product.images[0] || ''}
                      alt={product.name}
                      objectPosition={product.objectPosition}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#A6A096]">
                      {product.gender} · {product.category}
                    </p>
                    <p className="mt-1 truncate text-sm font-medium text-[#F2EFE9]">{product.name}</p>
                    <p className="mt-1 text-xs tabular-nums text-[#C7B08B]">{money(product.priceCents)}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {query.trim() && matches.length > 0 && (
            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => {
                  onSubmitQuery(query);
                  onClose();
                }}
                className="border border-[#F2EFE9] px-6 py-3 text-xs font-medium tracking-[0.06em] text-[#F2EFE9] transition-colors hover:bg-[#F2EFE9] hover:text-[#0E0D0C]"
              >
                View all results for &ldquo;{query}&rdquo;
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

