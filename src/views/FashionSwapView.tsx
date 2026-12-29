import { Plus, Repeat, Search, ShieldCheck, Star, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import { SWAP_CATEGORIES, SWAP_CONDITIONS, SWAP_SIZES } from '../lib/fashionSwap';
import { useLocale } from '../lib/locale-context';
import type { SwapCashPreference, SwapCondition, SwapListing } from '../types';

const SWAP_PRESET_IMAGES = [
  { label: 'Cashmere Overcoat', url: '/images/product_cashmere_overcoat_1798097181092.jpg' },
  { label: 'Ivory Trench', url: '/images/product_lina_ivory_trench.jpg' },
  { label: 'Calfskin Loafers', url: '/images/arrival_loafer_dark_1798100556921.jpg' },
  { label: 'Belt Bag', url: '/images/arrival_belt_bag_dark_1798100556237.jpg' },
  { label: 'Chelsea Boot', url: '/images/product_chelsea_boot_1798268976705.jpg' },
  { label: 'Charcoal Blazer', url: '/images/product_charcoal_blazer_1798268978307.jpg' },
];

interface FashionSwapViewProps {
  onOpenSwap: (listingId: string) => void;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
}

export function FashionSwapView({
  onOpenSwap,
  isSignedIn,
  onRequireSignIn,
}: FashionSwapViewProps) {
  const { money } = useLocale();
  const [listings, setListings] = useState<SwapListing[]>([]);
  const [featured, setFeatured] = useState<SwapListing[]>([]);
  const [recent, setRecent] = useState<SwapListing[]>([]);
  const [trending, setTrending] = useState<SwapListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [category, setCategory] = useState('all');
  const [brand, setBrand] = useState('');
  const [size, setSize] = useState('all');
  const [condition, setCondition] = useState('all');
  const [availability, setAvailability] = useState('all');
  const [minValue, setMinValue] = useState('');
  const [maxValue, setMaxValue] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'recent' | 'value_desc' | 'value_asc'>('recent');

  // Create Listing Modal
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [itemBrand, setItemBrand] = useState('');
  const [itemCat, setItemCat] = useState<string>(SWAP_CATEGORIES[0]);
  const [itemSize, setItemSize] = useState<string>('M');
  const [itemCond, setItemCond] = useState<SwapCondition>('Like New');
  const [description, setDescription] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [estimatedValue, setEstimatedValue] = useState('');
  const [prefCats, setPrefCats] = useState<string[]>(['Luxury Clothing', 'Outerwear']);
  const [prefSizes, setPrefSizes] = useState('M, L');
  const [cashPref, setCashPref] = useState<SwapCashPreference>('even_swap');
  const [image, setImage] = useState(SWAP_PRESET_IMAGES[0].url);
  const [creating, setCreating] = useState(false);
  const [createMsg, setCreateMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadSwaps = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const res = await api.getSwapListings({
        category,
        brand,
        size,
        condition,
        availability,
        minValueCents: minValue ? Math.round(Number(minValue) * 100) : null,
        maxValueCents: maxValue ? Math.round(Number(maxValue) * 100) : null,
        query,
        sort,
      });
      setListings(res.listings);
      setFeatured(res.featured);
      setRecent(res.recent);
      setTrending(res.trending);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load swap items.');
    } finally {
      setLoading(false);
    }
  }, [category, brand, size, condition, availability, minValue, maxValue, query, sort]);

  useEffect(() => {
    void loadSwaps(true);
  }, [loadSwaps]);

  const handleFileUpload = (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setCreateMsg({ kind: 'err', text: 'Upload a JPEG, PNG, or WebP photo.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 960;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setImage(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const togglePrefCat = (cat: string) => {
    setPrefCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat].slice(0, 5),
    );
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateMsg(null);
    try {
      const created = await api.createSwapListing({
        title: title.trim(),
        description: description.trim(),
        images: [image.trim()],
        brand: itemBrand.trim(),
        category: itemCat,
        size: itemSize,
        condition: itemCond,
        originalPriceCents: originalPrice ? Math.round(Number(originalPrice) * 100) : null,
        estimatedValueCents: estimatedValue ? Math.round(Number(estimatedValue) * 100) : null,
        preferredCategories: prefCats,
        preferredSizes: prefSizes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        cashPreference: cashPref,
      });
      setCreateMsg({ kind: 'ok', text: `"${created.listing.title}" is now live in the Swap Zone.` });
      setTitle('');
      setItemBrand('');
      setDescription('');
      setOriginalPrice('');
      setEstimatedValue('');
      void loadSwaps(false);
    } catch (err) {
      setCreateMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to create listing.',
      });
    } finally {
      setCreating(false);
    }
  };

  const renderCard = (item: SwapListing) => (
    <article
      key={item.id}
      className="group flex flex-col border border-[#262421] bg-[#141413] transition-colors hover:border-[#C7A683]/60"
    >
      <div className="relative aspect-[3/4] overflow-hidden border-b border-[#262421] bg-[#0C0C0B]">
        <ProductImage
          src={item.images[0] || ''}
          alt={item.title}
          objectPosition={item.objectPosition || '50% 18%'}
          zoom
        />
        <span
          className={`absolute left-2.5 top-2.5 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] ${
            item.status === 'available'
              ? 'bg-[#0C0C0B]/90 text-[#C7A683]'
              : 'bg-[#262421]/95 text-[#A49E95]'
          }`}
        >
          {item.status}
        </span>
        <span className="absolute right-2.5 top-2.5 bg-[#0C0C0B]/85 px-2 py-0.5 font-mono text-[10px] text-[#F5F2EC]">
          {item.size}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
          <span className="truncate">{item.brand}</span>
          <span>{item.condition}</span>
        </div>
        <h3 className="mt-1.5 line-clamp-2 font-display text-lg leading-snug text-[#F5F2EC]">
          {item.title}
        </h3>
        <div className="mt-2 flex items-center justify-between text-xs text-[#A49E95]">
          <span className="inline-flex items-center gap-1 truncate">
            {item.ownerName}
            {(item.ownerCompletedSwaps ?? 0) > 0 && (
              <ShieldCheck className="h-3.5 w-3.5 text-[#C7A683]" aria-label="Verified swapper" />
            )}
          </span>
          {(item.ownerRating ?? 0) > 0 && (
            <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-[#C7A683]">
              <Star className="h-3 w-3 fill-[#C7A683]" />
              {item.ownerRating?.toFixed(1)}
            </span>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#262421] pt-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">Est. Value</p>
            <p className="font-mono text-sm tabular-nums text-[#F5F2EC]">
              {item.estimatedValueCents ? money(item.estimatedValueCents) : 'Open Trade'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenSwap(item.id)}
            className="border border-[#F5F2EC] px-3 py-1.5 text-[11px] uppercase tracking-[0.1em] text-[#F5F2EC] transition-colors hover:bg-[#F5F2EC] hover:text-[#0C0C0B]"
          >
            View Details
          </button>
        </div>
      </div>
    </article>
  );

  const hasActiveFilter =
    category !== 'all' ||
    Boolean(brand.trim()) ||
    size !== 'all' ||
    condition !== 'all' ||
    availability !== 'all' ||
    Boolean(minValue) ||
    Boolean(maxValue) ||
    Boolean(query.trim());

  const categoryQuickPick = ['all', 'Luxury Clothing', 'Streetwear', 'Sneakers', 'Accessories'];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      {/* Header */}
      <div className="flex flex-col gap-6 border-b border-[#262421] pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#C7A683]">
            Circular Luxury Exchange
          </p>
          <h1 className="mt-2 font-display text-4xl font-normal tracking-tight text-[#F5F2EC] sm:text-5xl">
            Fashion Swap Zone
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#A49E95]">
            Trade verified wardrobe pieces directly with fellow collectors. Negotiate privately,
            track dual-confirmed shipping, and build your verified swap reputation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!isSignedIn) {
              onRequireSignIn();
              return;
            }
            setCreateMsg(null);
            setShowCreate(true);
          }}
          className="inline-flex items-center gap-2 self-start bg-[#C7A683] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#0C0C0B] transition-colors hover:bg-[#d8bc9d] lg:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          List Item for Swap
        </button>
      </div>

      {/* Category tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {categoryQuickPick.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`border px-3.5 py-2 text-[11px] uppercase tracking-[0.1em] transition-colors ${
              category === cat
                ? 'border-[#F5F2EC] bg-[#F5F2EC] text-[#0C0C0B]'
                : 'border-[#262421] bg-[#141413] text-[#A49E95] hover:border-[#C7A683] hover:text-[#F5F2EC]'
            }`}
          >
            {cat === 'all' ? 'All Categories' : cat}
          </button>
        ))}
      </div>

      {/* Full Filter Bar */}
      <div className="mt-4 grid gap-3 border border-[#262421] bg-[#141413] p-4 sm:grid-cols-2 lg:grid-cols-12">
        <label className="relative flex items-center sm:col-span-2 lg:col-span-4">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#A49E95]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search garment, brand, or owner..."
            className="w-full border border-[#262421] bg-[#0C0C0B] py-2 pl-9 pr-3 text-sm text-[#F5F2EC] placeholder:text-[#A49E95]/70 focus:border-[#C7A683] focus:outline-none"
          />
        </label>
        <input
          type="text"
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          placeholder="Brand filter"
          className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC] placeholder:text-[#A49E95]/70 lg:col-span-2"
        />
        <select
          value={size}
          onChange={(e) => setSize(e.target.value)}
          className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC] lg:col-span-2"
        >
          <option value="all">All Sizes</option>
          {SWAP_SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC] lg:col-span-2"
        >
          <option value="all">All Conditions</option>
          {SWAP_CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={availability}
          onChange={(e) => setAvailability(e.target.value)}
          className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC] lg:col-span-2"
        >
          <option value="all">Any Status</option>
          <option value="available">Available</option>
          <option value="reserved">Reserved</option>
          <option value="swapped">Swapped</option>
        </select>
        <input
          type="number"
          min={0}
          value={minValue}
          onChange={(e) => setMinValue(e.target.value)}
          placeholder="Min value ($)"
          className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC] lg:col-span-3"
        />
        <input
          type="number"
          min={0}
          value={maxValue}
          onChange={(e) => setMaxValue(e.target.value)}
          placeholder="Max value ($)"
          className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC] lg:col-span-3"
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as 'recent' | 'value_desc' | 'value_asc')}
          className={`border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC] ${
            hasActiveFilter ? 'sm:col-span-1 lg:col-span-4' : 'sm:col-span-2 lg:col-span-6'
          }`}
        >
          <option value="recent">Sort: Recently Added</option>
          <option value="value_desc">Sort: Value High → Low</option>
          <option value="value_asc">Sort: Value Low → High</option>
        </select>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setBrand('');
              setSize('all');
              setCondition('all');
              setAvailability('all');
              setMinValue('');
              setMaxValue('');
              setQuery('');
            }}
            className="border border-[#262421] px-3 py-2 text-xs uppercase tracking-[0.1em] text-[#C7A683] hover:border-[#C7A683] lg:col-span-2"
          >
            Reset Filters
          </button>
        )}
      </div>

      {error && (
        <div className="mt-6 border border-[#7c3b34] bg-[#241615] px-4 py-3 text-sm text-[#f3b3ac]">
          {error}
        </div>
      )}

      {/* Curated Showcase Sections when browsing default catalog */}
      {!hasActiveFilter && featured.length > 0 && (
        <section className="mt-10">
          <div className="mb-5 flex items-center gap-2">
            <Repeat className="h-4 w-4 text-[#C7A683]" />
            <h2 className="font-display text-2xl text-[#F5F2EC]">Featured Swap Items</h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.slice(0, 3).map(renderCard)}
          </div>
        </section>
      )}

      {!hasActiveFilter && trending.length > 0 && (
        <section className="mt-12 border-t border-[#262421] pt-10">
          <h2 className="mb-5 font-display text-2xl text-[#F5F2EC]">Trending Swaps</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {trending.slice(0, 4).map(renderCard)}
          </div>
        </section>
      )}

      {/* Full / Filtered Grid */}
      <section className="mt-12 border-t border-[#262421] pt-10">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-display text-2xl text-[#F5F2EC]">
            {hasActiveFilter ? 'Matching Swap Pieces' : 'Recently Added'}
          </h2>
          <span className="font-mono text-xs text-[#A49E95]">
            {(hasActiveFilter ? listings : recent.length ? listings : []).length} item(s)
          </span>
        </div>
        {loading ? (
          <div className="py-16 text-center text-sm text-[#A49E95]">Loading Swap Zone...</div>
        ) : listings.length === 0 ? (
          <div className="border border-[#262421] bg-[#141413] py-16 text-center text-sm text-[#A49E95]">
            No swap items match these filters yet.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{listings.map(renderCard)}</div>
        )}
      </section>

      {/* Create Swap Listing Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="List item for swap"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border border-[#262421] bg-[#141413] p-6">
            <div className="flex items-start justify-between border-b border-[#262421] pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#C7A683]">Swap Zone</p>
                <h2 className="mt-1 font-display text-2xl text-[#F5F2EC]">
                  Create Swap Listing
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-[#A49E95] hover:text-[#F5F2EC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Product Name *
                  </label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Archive Wool Trench"
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Brand *
                  </label>
                  <input
                    required
                    value={itemBrand}
                    onChange={(e) => setItemBrand(e.target.value)}
                    placeholder="e.g., VASTRA Studio"
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Category *
                  </label>
                  <select
                    value={itemCat}
                    onChange={(e) => setItemCat(e.target.value)}
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                  >
                    {SWAP_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Size *
                  </label>
                  <select
                    value={itemSize}
                    onChange={(e) => setItemSize(e.target.value)}
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                  >
                    {SWAP_SIZES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Condition *
                  </label>
                  <select
                    value={itemCond}
                    onChange={(e) => setItemCond(e.target.value as SwapCondition)}
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                  >
                    {SWAP_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Original Price ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={originalPrice}
                    onChange={(e) => setOriginalPrice(e.target.value)}
                    placeholder="Optional"
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Estimated Value ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={estimatedValue}
                    onChange={(e) => setEstimatedValue(e.target.value)}
                    placeholder="Optional"
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Cash Preference
                  </label>
                  <select
                    value={cashPref}
                    onChange={(e) => setCashPref(e.target.value as SwapCashPreference)}
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                  >
                    <option value="even_swap">Even swap only</option>
                    <option value="open_to_cash">Open to cash diff</option>
                    <option value="cash_required">Cash diff required</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                  Description *
                </label>
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Condition notes, fabric, wear history, and measurements..."
                  className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                />
              </div>

              <div>
                <label className="mb-2 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                  Preferred Exchange Categories
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SWAP_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => togglePrefCat(c)}
                      className={`border px-2.5 py-1 text-[11px] ${
                        prefCats.includes(c)
                          ? 'border-[#C7A683] bg-[#C7A683]/15 text-[#C7A683]'
                          : 'border-[#262421] text-[#A49E95]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                  Preferred Sizes (comma separated)
                </label>
                <input
                  value={prefSizes}
                  onChange={(e) => setPrefSizes(e.target.value)}
                  placeholder="S, M, EU 41"
                  className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                />
              </div>

              <div>
                <label className="mb-2 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                  Item Image (Studio Preset or Upload)
                </label>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {SWAP_PRESET_IMAGES.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setImage(p.url)}
                      className={`overflow-hidden border ${
                        image === p.url ? 'border-[#C7A683]' : 'border-[#262421]'
                      }`}
                    >
                      <div className="aspect-[3/4]">
                        <ProductImage src={p.url} alt={p.label} />
                      </div>
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC] hover:border-[#C7A683]">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0])}
                    />
                  </label>
                  <input
                    value={image.startsWith('data:') ? '' : image}
                    onChange={(e) => setImage(e.target.value)}
                    placeholder="Or paste https:// image URL"
                    className="flex-1 border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC]"
                  />
                </div>
              </div>

              {createMsg && (
                <div
                  className={`border px-3.5 py-2.5 text-xs ${
                    createMsg.kind === 'ok'
                      ? 'border-[#C7A683]/60 bg-[#1C1B19] text-[#F5F2EC]'
                      : 'border-[#7c3b34] bg-[#241615] text-[#f3b3ac]'
                  }`}
                >
                  {createMsg.text}
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-[#262421] pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="border border-[#262421] px-4 py-2 text-xs uppercase text-[#A49E95]"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="bg-[#C7A683] px-5 py-2 text-xs font-medium uppercase tracking-[0.12em] text-[#0C0C0B] disabled:opacity-50"
                >
                  {creating ? 'Publishing...' : 'Publish Swap Listing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
