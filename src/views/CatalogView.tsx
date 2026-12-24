import { SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ProductCard } from '../components/ProductCard';
import { ProductImage } from '../components/ProductImage';
import { filterAndSortProducts } from '../lib/commerce';
import { useLocale } from '../lib/locale-context';
import type { PageRoute, Product } from '../types';

interface CatalogViewProps {
  route: PageRoute;
  products: Product[];
  wishlist: string[];
  initialCollection?: string;
  initialQuery?: string;
  onClearQuery: () => void;
  onOpenProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onQuickAdd: (productId: string, variantId: string) => void;
}

const HEADING_MAP: Record<string, { title: string; subtitle: string }> = {
  shop: { title: 'All pieces', subtitle: 'Tailoring, outerwear, silk shirting, and permanent wardrobe staples.' },
  women: { title: 'Women', subtitle: 'Fluid drapery, structured wool coats, and luminous mulberry silk.' },
  men: { title: 'Men', subtitle: 'Unstructured Belgian linen tailoring, melton overcoats, and fine merino.' },
  collections: { title: 'Collections', subtitle: 'Seasonal chapters anchored in proportion, texture, and calm neutrality.' },
  'new-arrivals': { title: 'New arrivals', subtitle: 'Latest editions from our Autumn / Winter 2026 studio release.' },
  trending: { title: 'Trending', subtitle: 'Most sought-after silhouettes selected by VASTRA clients.' },
  sale: { title: 'Seasonal archive', subtitle: 'Select pieces from prior runs offered at reduced archive pricing.' },
  wishlist: { title: 'Saved wishlist', subtitle: 'Your curated shortlist of pieces to revisit or add to bag.' },
};

export function CatalogView({
  route,
  products,
  wishlist,
  initialCollection = 'all',
  initialQuery = '',
  onClearQuery,
  onOpenProduct,
  onToggleWishlist,
  onQuickAdd,
}: CatalogViewProps) {
  const { money } = useLocale();
  const [category, setCategory] = useState('all');
  const [collection, setCollection] = useState(initialCollection);
  const [size, setSize] = useState('all');
  const [color, setColor] = useState('all');
  const [maxPrice, setMaxPrice] = useState(120000);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState<'featured' | 'newest' | 'price-asc' | 'price-desc'>('featured');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  const meta = HEADING_MAP[route] ?? HEADING_MAP.shop;

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))).sort(),
    [products],
  );
  const collections = useMemo(
    () => Array.from(new Set(products.map((p) => p.collection))).sort(),
    [products],
  );
  const sizes = ['XS', 'S', 'M', 'L', 'XL'];
  const colors = useMemo(
    () => Array.from(new Set(products.flatMap((p) => p.variants.map((v) => v.colorName)))).sort(),
    [products],
  );

  const basePool = useMemo(() => {
    if (route === 'wishlist') return products.filter((p) => wishlist.includes(p.id));
    return products;
  }, [products, route, wishlist]);

  const filtered = useMemo(
    () =>
      filterAndSortProducts(basePool, {
        query: initialQuery,
        gender: route === 'women' ? 'women' : route === 'men' ? 'men' : 'all',
        category,
        collection: route === 'collections' ? collection : collection !== 'all' ? collection : 'all',
        size,
        color,
        maxPriceCents: maxPrice,
        inStockOnly,
        isNew: route === 'new-arrivals',
        isTrending: route === 'trending',
        isSale: route === 'sale',
        sort,
      }),
    [basePool, initialQuery, route, category, collection, size, color, maxPrice, inStockOnly, sort],
  );

  const comparedProducts = useMemo(
    () => products.filter((p) => compareIds.includes(p.id)),
    [products, compareIds],
  );

  const toggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= 3) return [...prev.slice(1), productId];
      return [...prev, productId];
    });
  };

  const resetFilters = () => {
    setCategory('all');
    setCollection('all');
    setSize('all');
    setColor('all');
    setMaxPrice(120000);
    setInStockOnly(false);
    setSort('featured');
    onClearQuery();
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 lg:px-12 lg:py-16">
      <div className="border-b border-[#262421] pb-8">
        <p className="text-xs text-[#C7A683]">VASTRA · {route === 'wishlist' ? 'Personal shortlist' : 'Catalog'}</p>
        <div className="mt-2 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-4xl font-normal text-[#F5F2EC] sm:text-5xl">
              {initialQuery ? `Search: "${initialQuery}"` : meta.title}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[#A49E95]">{meta.subtitle}</p>
          </div>
          <p className="text-xs tabular-nums text-[#A49E95]">
            {filtered.length} {filtered.length === 1 ? 'piece' : 'pieces'}
          </p>
        </div>

        {/* Filter toolbar */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              className="inline-flex h-10 items-center gap-2 border border-[#262421] bg-[#141413] px-4 text-xs font-medium text-[#F5F2EC] transition-colors hover:border-[#C7A683]"
              aria-expanded={filtersOpen}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span>Filters</span>
            </button>

            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                onClick={() => setCategory('all')}
                className={`h-10 px-3 text-xs font-medium transition-colors ${
                  category === 'all' ? 'bg-[#F5F2EC] text-[#0C0C0B]' : 'text-[#A49E95] hover:text-[#F5F2EC]'
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`h-10 px-3 text-xs font-medium transition-colors ${
                    category === cat ? 'bg-[#F5F2EC] text-[#0C0C0B]' : 'text-[#A49E95] hover:text-[#F5F2EC]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {initialQuery && (
              <button
                type="button"
                onClick={onClearQuery}
                className="inline-flex h-10 items-center gap-1.5 border border-[#C7A683] px-3 text-xs text-[#F5F2EC]"
              >
                <span>Clear search</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="catalog-sort" className="text-xs text-[#A49E95]">
              Sort
            </label>
            <select
              id="catalog-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              className="h-10 border border-[#262421] bg-[#141413] px-3 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
            >
              <option value="featured">Featured</option>
              <option value="newest">Newest</option>
              <option value="price-asc">Price: Low to high</option>
              <option value="price-desc">Price: High to low</option>
            </select>
          </div>
        </div>

        {/* Expanded filter panel */}
        {filtersOpen && (
          <div className="mt-6 grid grid-cols-1 gap-6 border-t border-[#262421] pt-6 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="filter-category" className="block text-xs font-medium text-[#F5F2EC]">
                Category
              </label>
              <select
                id="filter-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-2 h-10 w-full border border-[#262421] bg-[#141413] px-3 text-xs text-[#F5F2EC]"
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-collection" className="block text-xs font-medium text-[#F5F2EC]">
                Collection
              </label>
              <select
                id="filter-collection"
                value={collection}
                onChange={(e) => setCollection(e.target.value)}
                className="mt-2 h-10 w-full border border-[#262421] bg-[#141413] px-3 text-xs text-[#F5F2EC]"
              >
                <option value="all">All collections</option>
                {collections.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-size" className="block text-xs font-medium text-[#F5F2EC]">
                Size
              </label>
              <select
                id="filter-size"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="mt-2 h-10 w-full border border-[#262421] bg-[#141413] px-3 text-xs text-[#F5F2EC]"
              >
                <option value="all">All sizes</option>
                {sizes.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-color" className="block text-xs font-medium text-[#F5F2EC]">
                Color
              </label>
              <select
                id="filter-color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="mt-2 h-10 w-full border border-[#262421] bg-[#141413] px-3 text-xs text-[#F5F2EC]"
              >
                <option value="all">All colors</option>
                {colors.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-between gap-2">
              <label htmlFor="filter-price" className="flex justify-between text-xs font-medium text-[#F5F2EC]">
                <span>Max price</span>
                <span className="tabular-nums text-[#C7A683]">{money(maxPrice)}</span>
              </label>
              <input
                id="filter-price"
                type="range"
                min={20000}
                max={120000}
                step={5000}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-[#C7A683]"
              />
              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#A49E95]">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="accent-[#C7A683]"
                  />
                  <span>In stock only</span>
                </label>
                <button type="button" onClick={resetFilters} className="text-xs text-[#C7A683] underline">
                  Reset
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="py-24 text-center">
          <p className="font-display text-3xl text-[#F5F2EC]">No pieces match these filters</p>
          <p className="mt-2 text-sm text-[#A49E95]">Adjust your filters or explore the full wardrobe.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-6 border border-[#F5F2EC] px-6 py-3 text-xs font-medium tracking-[0.06em] text-[#F5F2EC] transition-colors hover:bg-[#F5F2EC] hover:text-[#0C0C0B]"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlist.includes(product.id)}
              isCompared={compareIds.includes(product.id)}
              onOpenProduct={onOpenProduct}
              onToggleWishlist={onToggleWishlist}
              onQuickAdd={onQuickAdd}
              onToggleCompare={route === 'wishlist' ? undefined : toggleCompare}
            />
          ))}
        </div>
      )}

      {/* Subtle comparison bar */}
      {compareIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#C7A683]/60 bg-[#141413] px-4 py-3 shadow-lg sm:px-8">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
            <p className="text-xs text-[#F5F2EC]">
              Comparing <span className="font-medium tabular-nums text-[#C7A683]">{compareIds.length}</span> / 3 pieces
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="text-xs text-[#A49E95] hover:text-[#F5F2EC]"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={compareIds.length < 2}
                onClick={() => setCompareModalOpen(true)}
                className="bg-[#F5F2EC] px-5 py-2 text-xs font-medium text-[#0C0C0B] disabled:opacity-40"
              >
                Compare side by side
              </button>
            </div>
          </div>
        </div>
      )}

      {compareModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product comparison"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
        >
          <div className="max-h-[88vh] w-full max-w-4xl overflow-y-auto border border-[#262421] bg-[#141413] p-6 text-[#F5F2EC] sm:p-8">
            <div className="flex items-center justify-between border-b border-[#262421] pb-4">
              <h2 className="font-display text-3xl text-[#F5F2EC]">Piece comparison</h2>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center text-[#F5F2EC] hover:bg-[#1C1B19]"
                aria-label="Close comparison"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
              {comparedProducts.map((p) => (
                <div key={p.id} className="space-y-3 border-b border-[#262421] pb-4 sm:border-b-0">
                  <div className="aspect-[3/4] overflow-hidden bg-[#1C1B19]">
                    <ProductImage src={p.images[0] || ''} alt={p.name} objectPosition={p.objectPosition} />
                  </div>
                  <h3 className="text-sm font-medium text-[#F5F2EC]">{p.name}</h3>
                  <p className="text-sm tabular-nums text-[#C7A683]">{money(p.priceCents)}</p>
                  <dl className="space-y-2 border-t border-[#262421] pt-3 text-xs">
                    <div>
                      <dt className="text-[#A49E95]">Fabric</dt>
                      <dd className="text-[#F5F2EC]">{p.fabric}</dd>
                    </div>
                    <div>
                      <dt className="text-[#A49E95]">Origin</dt>
                      <dd className="text-[#F5F2EC]">{p.origin}</dd>
                    </div>
                    <div>
                      <dt className="text-[#A49E95]">Fit</dt>
                      <dd className="text-[#F5F2EC]">{p.fitNote}</dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

