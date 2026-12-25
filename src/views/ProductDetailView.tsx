import { ArrowLeft, Box, Heart, Image as ImageIcon, Ruler, Star, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import { useLocale } from '../lib/locale-context';
import type { Product, Review } from '../types';

const Product3DViewer = lazy(() => import('../components/Product3DViewer'));

interface ProductDetailViewProps {
  product: Product;
  allProducts?: Product[];
  reviews: Review[];
  recentlyViewed?: Product[];
  isWishlisted: boolean;
  onBack: () => void;
  onOpenProduct?: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onAddToBag: (productId: string, variantId: string) => void;
  onReviewAdded: (review: Review) => void;
  onOpenSizeGuide: () => void;
}

export function ProductDetailView({
  product,
  reviews,
  isWishlisted,
  onBack,
  onToggleWishlist,
  onAddToBag,
  onReviewAdded,
  onOpenSizeGuide,
}: ProductDetailViewProps) {
  const { money } = useLocale();

  const colors = useMemo(() => {
    const map = new Map<string, string>();
    for (const v of product.variants) map.set(v.colorName, v.colorHex);
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [product.variants]);

  const [selectedColor, setSelectedColor] = useState(colors[0]?.name || '');
  const [selectedSize, setSelectedSize] = useState('');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [zoomed, setZoomed] = useState(false);

  const [bisEmail, setBisEmail] = useState('');
  const [bisStatus, setBisStatus] = useState('');

  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revBody, setRevBody] = useState('');
  const [revFeedback, setRevFeedback] = useState('');

  useEffect(() => {
    setSelectedColor(colors[0]?.name || '');
    const firstAvail = product.variants.find((v) => v.colorName === colors[0]?.name && v.stock > 0)
      || product.variants[0];
    setSelectedSize(firstAvail?.size || '');
    setActiveImageIdx(0);
    setViewMode('2d');
    setZoomed(false);
    setBisStatus('');
  }, [product.id, colors, product.variants]);

  const sizesForColor = useMemo(
    () => product.variants.filter((v) => v.colorName === selectedColor),
    [product.variants, selectedColor],
  );

  const selectedVariant =
    sizesForColor.find((v) => v.size === selectedSize) || sizesForColor[0] || product.variants[0];

  const productReviews = useMemo(
    () => reviews.filter((r) => r.productId === product.id),
    [reviews, product.id],
  );
  const avgRating = useMemo(() => {
    if (productReviews.length === 0) return null;
    return (productReviews.reduce((s, r) => s + r.rating, 0) / productReviews.length).toFixed(1);
  }, [productReviews]);

  const selectedColorHex =
    colors.find((c) => c.name === selectedColor)?.hex || selectedVariant?.colorHex || '#3E3A35';

  const handleBackInStock = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedVariant || !bisEmail.trim()) return;
    try {
      await api.subscribeBackInStock(product.id, selectedVariant.id, bisEmail.trim());
      setBisStatus('We will notify you when this size returns.');
      setBisEmail('');
    } catch (err) {
      setBisStatus(err instanceof Error ? err.message : 'Unable to save alert.');
    }
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRevFeedback('');
    try {
      const { review } = await api.submitReview(product.id, {
        authorName: revName,
        rating: revRating,
        title: revTitle,
        body: revBody,
      });
      onReviewAdded(review);
      setRevName('');
      setRevTitle('');
      setRevBody('');
      setRevRating(5);
      setRevFeedback('Thank you — your review is now published.');
    } catch (err) {
      setRevFeedback(err instanceof Error ? err.message : 'Could not publish review.');
    }
  };

  const gallery = product.images.length > 0 ? product.images : [''];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 lg:px-12 lg:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#A49E95] hover:text-[#F5F2EC]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to catalog</span>
      </button>

      {/* Main Split: Sticky gallery left + contiguous purchase module right */}
      <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
        <div className="lg:col-span-7">
          <div className="lg:sticky lg:top-24">
            {/* 2D Photo / 3D Studio View mode switcher */}
            <div className="mb-3 flex items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Product display mode"
                className="inline-flex border border-[#262421] bg-[#141413] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === '2d'}
                  onClick={() => setViewMode('2d')}
                  className={`inline-flex h-8 items-center gap-1.5 px-3.5 text-[11px] font-medium tracking-[0.06em] transition-colors ${
                    viewMode === '2d'
                      ? 'bg-[#F5F2EC] text-[#0C0C0B]'
                      : 'text-[#A49E95] hover:text-[#F5F2EC]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>2D Photo</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === '3d'}
                  onClick={() => {
                    setZoomed(false);
                    setViewMode('3d');
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 px-3.5 text-[11px] font-medium tracking-[0.06em] transition-colors ${
                    viewMode === '3d'
                      ? 'bg-[#C7A683] text-[#0C0C0B]'
                      : 'text-[#A49E95] hover:text-[#F5F2EC]'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>3D View</span>
                </button>
              </div>
              <span className="text-[11px] text-[#8C857A]">
                {viewMode === '3d' ? 'Interactive 360° showcase' : 'Click photo to zoom'}
              </span>
            </div>

            {viewMode === '3d' ? (
              <Suspense
                fallback={
                  <div
                    className={`flex w-full items-center justify-center border border-[#262421] bg-[#0E0E0D] ${
                      product.category === 'Accessories' || product.category === 'Footwear'
                        ? 'aspect-[4/3]'
                        : 'aspect-[3/4]'
                    }`}
                  >
                    <p className="text-xs tracking-[0.1em] text-[#A49E95]">Loading 3D view...</p>
                  </div>
                }
              >
                <Product3DViewer
                  imageUrl={gallery[activeImageIdx] || gallery[0]}
                  productName={product.name}
                  sku={product.sku}
                  category={product.category}
                  fabric={product.fabric}
                  colorName={selectedColor || 'Default'}
                  colorHex={selectedColorHex}
                  objectPosition={product.objectPosition}
                />
              </Suspense>
            ) : (
              <div
                onClick={() => setZoomed((z) => !z)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setZoomed((z) => !z);
                  }
                }}
                aria-label={zoomed ? 'Zoom out garment image' : 'Zoom in garment image'}
                className={`relative w-full cursor-zoom-in overflow-hidden bg-[#141413] ${
                  product.category === 'Accessories' || product.category === 'Footwear'
                    ? 'aspect-[4/3]'
                    : 'aspect-[3/4]'
                }`}
              >
                <ProductImage
                  src={gallery[activeImageIdx] || gallery[0]}
                  alt={`${product.name} — view ${activeImageIdx + 1}`}
                  objectPosition={product.objectPosition}
                  fit={product.category === 'Accessories' || product.category === 'Footwear' ? 'contain' : 'cover'}
                  className={zoomed ? 'scale-150 cursor-zoom-out' : ''}
                  priority
                />
                {zoomed && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setZoomed(false);
                    }}
                    aria-label="Reset zoom"
                    className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center bg-[#0C0C0B]/90 text-[#F5F2EC]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            {gallery.length > 1 && (
              <div className="mt-3 grid grid-cols-4 gap-3">
                {gallery.map((src, idx) => (
                  <button
                    key={`${src}-${idx}`}
                    type="button"
                    onClick={() => {
                      setActiveImageIdx(idx);
                      setZoomed(false);
                    }}
                    className={`aspect-[3/4] overflow-hidden border transition-colors ${
                      activeImageIdx === idx ? 'border-[#C7A683]' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                    aria-label={`Show image angle ${idx + 1}`}
                  >
                    <ProductImage src={src} alt={`${product.name} thumbnail ${idx + 1}`} objectPosition={product.objectPosition} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Purchase module */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <p className="text-xs text-[#A49E95]">
              {product.gender} · {product.collection} · <span className="font-mono text-[#C7A683]">{product.sku}</span>
            </p>
            <h1 className="font-display mt-2 text-3xl font-normal leading-tight text-[#F5F2EC] sm:text-4xl">
              {product.name}
            </h1>

            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-xl font-medium tabular-nums text-[#F5F2EC]">
                {money(product.priceCents)}
              </span>
              {product.compareAtCents && product.compareAtCents > product.priceCents && (
                <span className="text-sm tabular-nums text-[#8C857A] line-through">
                  {money(product.compareAtCents)}
                </span>
              )}
              {avgRating && (
                <span className="ml-auto flex items-center gap-1 text-xs text-[#A49E95]">
                  <Star className="h-3.5 w-3.5 fill-[#C7A683] text-[#C7A683]" />
                  <span className="tabular-nums text-[#F5F2EC]">{avgRating}</span>
                  <span>({productReviews.length})</span>
                </span>
              )}
            </div>

            <p className="mt-5 text-[15px] leading-relaxed text-[#A49E95]">{product.description}</p>

            {/* Color selector */}
            <div className="mt-7 border-t border-[#262421] pt-6">
              <p className="text-xs text-[#A49E95]">
                Color: <span className="font-medium text-[#F5F2EC]">{selectedColor}</span>
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                {colors.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => {
                      setSelectedColor(c.name);
                      const first = product.variants.find((v) => v.colorName === c.name && v.stock > 0)
                        || product.variants.find((v) => v.colorName === c.name);
                      if (first) setSelectedSize(first.size);
                    }}
                    aria-label={`Select color ${c.name}`}
                    aria-pressed={selectedColor === c.name}
                    className={`flex h-9 items-center gap-2 border px-3 text-xs transition-colors ${
                      selectedColor === c.name ? 'border-[#C7A683] text-[#F5F2EC]' : 'border-[#262421] text-[#A49E95]'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 border border-white/25"
                      style={{ backgroundColor: c.hex }}
                      aria-hidden="true"
                    />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Size selector */}
            <div className="mt-6">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#A49E95]">
                  Size: <span className="font-medium text-[#F5F2EC]">{selectedVariant?.size}</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenSizeGuide}
                  className="inline-flex items-center gap-1.5 text-[#F5F2EC] underline decoration-[#262421] underline-offset-4 hover:decoration-[#C7A683]"
                >
                  <Ruler className="h-3.5 w-3.5" />
                  <span>Size guide</span>
                </button>
              </div>
              <div className="mt-3 grid grid-cols-5 gap-2">
                {sizesForColor.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedSize(v.size)}
                    aria-pressed={selectedVariant?.id === v.id}
                    className={`h-11 border text-xs font-medium transition-colors ${
                      selectedVariant?.id === v.id
                        ? 'border-[#F5F2EC] bg-[#F5F2EC] text-[#0C0C0B]'
                        : v.stock === 0
                        ? 'border-[#262421] bg-[#141413] text-[#8C857A] line-through'
                        : 'border-[#262421] bg-[#0C0C0B] text-[#F5F2EC] hover:border-[#C7A683]'
                    }`}
                  >
                    {v.size}
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-xs text-[#A49E95]">
                {selectedVariant && selectedVariant.stock > 0
                  ? selectedVariant.stock <= selectedVariant.lowStockThreshold
                    ? `Low stock — ${selectedVariant.stock} remaining in atelier inventory.`
                    : 'In stock — dispatches within 1–2 business days (estimate).'
                  : 'Currently sold out in this size.'}
              </p>
            </div>

            {/* Primary CTA or Back-in-stock notification */}
            {selectedVariant && selectedVariant.stock > 0 ? (
              <div className="mt-7 flex gap-3">
                <button
                  type="button"
                  onClick={() => onAddToBag(product.id, selectedVariant.id)}
                  className="flex h-12 flex-1 items-center justify-center bg-[#F5F2EC] text-xs font-medium tracking-[0.08em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC]"
                >
                  Add to bag — {money(product.priceCents)}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                  aria-pressed={isWishlisted}
                  className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#F5F2EC] text-[#F5F2EC] transition-colors hover:bg-[#1C1B19]"
                >
                  <Heart className="h-4 w-4" fill={isWishlisted ? 'currentColor' : 'none'} />
                </button>
              </div>
            ) : (
              <form onSubmit={handleBackInStock} className="mt-7 border border-[#262421] bg-[#141413] p-4">
                <p className="text-xs font-medium text-[#F5F2EC]">Notify me when size {selectedVariant?.size} returns</p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="email"
                    required
                    value={bisEmail}
                    onChange={(e) => setBisEmail(e.target.value)}
                    placeholder="Email address"
                    className="h-10 flex-1 border border-[#262421] bg-[#0C0C0B] px-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A]"
                  />
                  <button type="submit" className="h-10 bg-[#F5F2EC] px-4 text-xs font-medium text-[#0C0C0B]">
                    Notify
                  </button>
                </div>
                {bisStatus && <p className="mt-2 text-xs text-[#C7A683]">{bisStatus}</p>}
              </form>
            )}

            {/* Garment details */}
            <dl className="mt-8 divide-y divide-[#262421] border-y border-[#262421] text-sm">
              <div className="py-4">
                <dt className="text-xs font-semibold tracking-[0.04em] text-[#F5F2EC]">Composition</dt>
                <dd className="mt-1 text-[#A49E95]">{product.fabric}</dd>
              </div>
              <div className="py-4">
                <dt className="text-xs font-semibold tracking-[0.04em] text-[#F5F2EC]">Care</dt>
                <dd className="mt-1 text-[#A49E95]">{product.care}</dd>
              </div>
              <div className="py-4">
                <dt className="text-xs font-semibold tracking-[0.04em] text-[#F5F2EC]">Fit &amp; Origin</dt>
                <dd className="mt-1 text-[#A49E95]">
                  {product.fitNote} · {product.origin}.
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-20 border-t border-[#262421] pt-14">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-display text-3xl font-normal text-[#F5F2EC]">Client reviews</h2>
            <p className="mt-2 text-sm text-[#A49E95]">
              {productReviews.length === 0
                ? 'Be the first to share thoughts on fabric drape, fit, and finish.'
                : `${productReviews.length} review${productReviews.length === 1 ? '' : 's'} · Average ${avgRating} / 5`}
            </p>

            <form onSubmit={handleReviewSubmit} className="mt-6 space-y-4 border-t border-[#262421] pt-6">
              <h3 className="text-xs font-semibold tracking-[0.04em] text-[#F5F2EC]">Write a review</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  placeholder="Your name"
                  className="h-10 border border-[#262421] bg-[#141413] px-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A]"
                />
                <select
                  value={revRating}
                  onChange={(e) => setRevRating(Number(e.target.value))}
                  aria-label="Rating"
                  className="h-10 border border-[#262421] bg-[#141413] px-3 text-xs text-[#F5F2EC]"
                >
                  <option value={5}>5 — Exceptional</option>
                  <option value={4}>4 — Very good</option>
                  <option value={3}>3 — Good</option>
                  <option value={2}>2 — Fair</option>
                  <option value={1}>1 — Poor</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={revTitle}
                onChange={(e) => setRevTitle(e.target.value)}
                placeholder="Headline"
                className="h-10 w-full border border-[#262421] bg-[#141413] px-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A]"
              />
              <textarea
                required
                rows={3}
                value={revBody}
                onChange={(e) => setRevBody(e.target.value)}
                placeholder="Share notes on fit, tailoring, and fabric..."
                className="w-full border border-[#262421] bg-[#141413] p-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A]"
              />
              <button
                type="submit"
                className="h-10 bg-[#F5F2EC] px-6 text-xs font-medium tracking-[0.06em] text-[#0C0C0B]"
              >
                Publish review
              </button>
              {revFeedback && <p className="text-xs text-[#C7A683]">{revFeedback}</p>}
            </form>
          </div>

          <div className="divide-y divide-[#262421] lg:col-span-7">
            {productReviews.map((review) => (
              <article key={review.id} className="py-6 first:pt-0">
                <div className="flex items-center justify-between text-xs text-[#A49E95]">
                  <span>
                    <strong className="font-medium text-[#F5F2EC]">{review.authorName}</strong>
                    {review.verifiedPurchase && <span> · Verified client</span>}
                  </span>
                  <span className="tabular-nums">{review.createdAt.slice(0, 10)}</span>
                </div>
                <p className="mt-2 text-sm font-medium text-[#C7A683]">
                  {'★'.repeat(review.rating)}
                  {'☆'.repeat(5 - review.rating)}{' '}
                  <span className="text-[#F5F2EC]">· {review.title}</span>
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#A49E95]">{review.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

