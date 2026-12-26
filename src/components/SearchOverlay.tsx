import { Camera, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { filterAndSortProducts } from '../lib/commerce';
import { useLocale } from '../lib/locale-context';
import type { Product } from '../types';
import { ProductImage } from './ProductImage';
import { VisualSearchPanel } from './VisualSearchPanel';

interface SearchOverlayProps {
  open: boolean;
  products: Product[];
  userId?: string | null;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onSubmitQuery: (query: string) => void;
}

const SUGGESTIONS = ['Cashmere', 'Silk shirt', 'Olive trench', 'Linen blazer', 'Trousers', 'Evening'];

export function SearchOverlay({
  open,
  products,
  userId,
  onClose,
  onSelectProduct,
  onSubmitQuery,
}: SearchOverlayProps) {
  const { money, tr } = useLocale();
  const [mode, setMode] = useState<'text' | 'visual'>('text');
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && mode === 'text') {
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [open, mode]);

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
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#0C0C0B]/98 text-[#F5F2EC] backdrop-blur-sm"
    >
      <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-8">
        <div className="flex items-center justify-between gap-4 border-b border-[#262421] pb-4">
          <div role="tablist" aria-label="Search mode" className="flex items-center gap-6">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'text'}
              onClick={() => setMode('text')}
              className={`inline-flex items-center gap-2 border-b-2 pb-1 text-xs font-medium tracking-[0.06em] transition-colors ${
                mode === 'text'
                  ? 'border-[#C7A683] text-[#F5F2EC]'
                  : 'border-transparent text-[#A49E95] hover:text-[#F5F2EC]'
              }`}
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Text search</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'visual'}
              onClick={() => setMode('visual')}
              className={`inline-flex items-center gap-2 border-b-2 pb-1 text-xs font-medium tracking-[0.06em] transition-colors ${
                mode === 'visual'
                  ? 'border-[#C7A683] text-[#F5F2EC]'
                  : 'border-transparent text-[#A49E95] hover:text-[#F5F2EC]'
              }`}
            >
              <Camera className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Visual search</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center text-[#F5F2EC] hover:bg-[#1C1B19]"
            aria-label="Close search"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        {mode === 'visual' ? (
          <div className="mt-6 pb-8">
            <VisualSearchPanel
              products={products}
              userId={userId}
              onSelectProduct={onSelectProduct}
              onClose={onClose}
            />
          </div>
        ) : (
          <>
            <div className="mt-5 flex items-center justify-between gap-4 border-b border-[#C7A683]/60 pb-4">
              <Search className="h-5 w-5 shrink-0 text-[#A49E95]" strokeWidth={1.5} />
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
                className="w-full bg-transparent text-lg text-[#F5F2EC] placeholder:text-[#8C857A] focus:outline-none sm:text-xl"
                aria-label="Search products"
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#A49E95]">
              <span>Suggested:</span>
              {SUGGESTIONS.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setQuery(term)}
                  className="text-[#F5F2EC] underline decoration-[#262421] underline-offset-4 transition-colors hover:decoration-[#C7A683]"
                >
                  {term}
                </button>
              ))}
            </div>

            <div className="mt-10 pb-8">
              {matches.length === 0 ? (
                <p className="py-12 text-center text-sm text-[#A49E95]">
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
                      className="group flex items-center gap-4 border-b border-[#262421] pb-4 text-left transition-colors hover:border-[#C7A683]"
                    >
                      <div className="h-24 w-[72px] shrink-0 overflow-hidden bg-[#141413]">
                        <ProductImage
                          src={product.images[0] || ''}
                          alt={product.name}
                          objectPosition={product.objectPosition}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-[#A49E95]">
                          {product.gender} · {product.category}
                        </p>
                        <p className="mt-1 truncate text-sm font-medium text-[#F5F2EC]">{product.name}</p>
                        <p className="mt-1 text-xs tabular-nums text-[#C7A683]">{money(product.priceCents)}</p>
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
                    className="border border-[#F5F2EC] px-6 py-3 text-xs font-medium tracking-[0.06em] text-[#F5F2EC] transition-colors hover:bg-[#F5F2EC] hover:text-[#0C0C0B]"
                  >
                    View all results for &ldquo;{query}&rdquo;
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
