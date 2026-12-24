import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { filterAndSortProducts, formatMoney } from '../lib/commerce';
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
      className="fixed inset-0 z-50 flex flex-col bg-[#F8F7F4]/98"
    >
      <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-8">
        <div className="flex items-center justify-between gap-4 border-b border-[#191817] pb-4">
          <Search className="h-5 w-5 shrink-0 text-[#5C5954]" strokeWidth={1.5} />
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
            placeholder="Search garments, fabrics, or collections (typo-tolerant)..."
            className="w-full bg-transparent text-lg text-[#191817] placeholder:text-[#767169] focus:outline-none sm:text-xl"
            aria-label="Search products"
          />
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center text-[#191817] hover:bg-[#F0EEE9]"
            aria-label="Close search"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#5C5954]">
          <span>Suggested:</span>
          {SUGGESTIONS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQuery(term)}
              className="text-[#191817] underline decoration-[#DEDAD1] underline-offset-4 transition-colors hover:decoration-[#191817]"
            >
              {term}
            </button>
          ))}
        </div>

        <div className="mt-10 max-h-[65vh] overflow-y-auto pb-8">
          {matches.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#5C5954]">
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
                  className="group flex items-center gap-4 border-b border-[#DEDAD1] pb-4 text-left transition-colors hover:border-[#191817]"
                >
                  <div className="h-24 w-[72px] shrink-0 overflow-hidden bg-[#F0EEE9]">
                    <ProductImage
                      src={product.images[0] || ''}
                      alt={product.name}
                      objectPosition={product.objectPosition}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#5C5954]">
                      {product.gender} · {product.category}
                    </p>
                    <p className="mt-1 truncate text-sm font-medium text-[#191817]">{product.name}</p>
                    <p className="mt-1 text-xs tabular-nums text-[#5C5954]">{formatMoney(product.priceCents)}</p>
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
                className="border border-[#191817] px-6 py-3 text-xs font-medium tracking-[0.06em] text-[#191817] transition-colors hover:bg-[#191817] hover:text-[#F8F7F4]"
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
