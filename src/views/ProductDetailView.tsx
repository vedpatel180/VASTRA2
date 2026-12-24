import { ArrowLeft, Heart, Ruler, Star, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ProductCard } from '../components/ProductCard';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import { formatMoney, getRelatedProducts } from '../lib/commerce';
import type { Product, Review } from '../types';

interface ProductDetailViewProps {
  product: Product;
  allProducts: Product[];
  reviews: Review[];
  recentlyViewed: Product[];
  isWishlisted: boolean;
  onBack: () => void;
  onOpenProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onAddToBag: (productId: string, variantId: string) => void;
  onReviewAdded: (review: Review) => void;
  onOpenSizeGuide: () => void;
}

export function ProductDetailView({
  product,
  allProducts,
  reviews,
  recentlyViewed,
  isWishlisted,
  onBack,
  onOpenProduct,
  onToggleWishlist,
  onAddToBag,
  onReviewAdded,
  onOpenSizeGuide,
}: ProductDetailViewProps) {
  const colors = useMemo(() => {
    const map = new Map<string, string>();
    for (const v of product.variants) map.set(v.colorName, v.colorHex);
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [product.variants]);

  const [selectedColor, setSelectedColor] = useState(colors[0]?.name || '');
  const [selectedSize, setSelectedSize] = useState('');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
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

  const related = useMemo(() => getRelatedProducts(product, allProducts, 3), [product, allProducts]);
  const recentOthers = useMemo(
    () => recentlyViewed.filter((p) => p.id !== product.id).slice(0, 3),
    [recentlyViewed, product.id],
  );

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
        className="inline-flex items-center gap-2 text-xs font-medium text-[#5C5954] hover:text-[#191817]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to catalog</span>
      </button>

      {/* Main Split: Sticky gallery left + contiguous purchase module right */}
      <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
        <div className="lg:col-span-7">
          <div className="lg:sticky lg:top-24">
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
              className="relative aspect-[3/4] w-full cursor-zoom-in overflow-hidden bg-[#F0EEE9]"
            >
              <ProductImage
                src={gallery[activeImageIdx] || gallery[0]}
                alt={`${product.name} — view ${activeImageIdx + 1}`}
                objectPosition={product.objectPosition}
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
                  className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center bg-[#F8F7F4]/90 text-[#191817]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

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
                      activeImageIdx === idx ? 'border-[#191817]' : 'border-transparent opacity-70 hover:opacity-100'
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
            <p className="text-xs text-[#5C5954]">
              {product.gender} · {product.collection} · <span className="font-mono">{product.sku}</span>
            </p>
            <h1 className="font-display mt-2 text-3xl font-normal leading-tight text-[#191817] sm:text-4xl">
              {product.name}
            </h1>

            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-xl font-medium tabular-nums text-[#191817]">
                {formatMoney(product.priceCents)}
              </span>
              {product.compareAtCents && product.compareAtCents > product.priceCents && (
                <span className="text-sm tabular-nums text-[#767169] line-through">
                  {formatMoney(product.compareAtCents)}
                </span>
              )}
              {avgRating && (
                <span className="ml-auto flex items-center gap-1 text-xs text-[#5C5954]">
                  <Star className="h-3.5 w-3.5 fill-[#191817] text-[#191817]" />
                  <span className="tabular-nums text-[#191817]">{avgRating}</span>
                  <span>({productReviews.length})</span>
                </span>
              )}
            </div>

            <p className="mt-5 text-[15px] leading-relaxed text-[#5C5954]">{product.description}</p>

            {/* Color selector */}
            <div className="mt-7 border-t border-[#DEDAD1] pt-6">
              <p className="text-xs text-[#5C5954]">
                Color: <span className="font-medium text-[#191817]">{selectedColor}</span>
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
                      selectedColor === c.name ? 'border-[#191817] text-[#191817]' : 'border-[#DEDAD1] text-[#5C5954]'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 border border-[#191817]/20"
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
                <span className="text-[#5C5954]">
                  Size: <span className="font-medium text-[#191817]">{selectedVariant?.size}</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenSizeGuide}
                  className="inline-flex items-center gap-1.5 text-[#191817] underline decoration-[#DEDAD1] underline-offset-4 hover:decoration-[#191817]"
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
                        ? 'border-[#191817] bg-[#191817] text-[#F8F7F4]'
                        : v.stock === 0
                        ? 'border-[#DEDAD1] bg-[#F0EEE9] text-[#767169] line-through'
                        : 'border-[#DEDAD1] bg-[#F8F7F4] text-[#191817] hover:border-[#191817]'
                    }`}
                  >
                    {v.size}
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-xs text-[#5C5954]">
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
                  className="flex h-12 flex-1 items-center justify-center bg-[#191817] text-xs font-medium tracking-[0.08em] text-[#F8F7F4] transition-colors hover:bg-[#2E2D2A]"
                >
                  Add to bag — {formatMoney(product.priceCents)}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                  aria-pressed={isWishlisted}
                  className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#191817] text-[#191817] transition-colors hover:bg-[#F0EEE9]"
                >
                  <Heart className="h-4 w-4" fill={isWishlisted ? 'currentColor' : 'none'} />
                </button>
              </div>
            ) : (
              <form onSubmit={handleBackInStock} className="mt-7 border border-[#DEDAD1] bg-[#F0EEE9] p-4">
                <p className="text-xs font-medium text-[#191817]">Notify me when size {selectedVariant?.size} returns</p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="email"
                    required
                    value={bisEmail}
                    onChange={(e) => setBisEmail(e.target.value)}
                    placeholder="Email address"
                    className="h-10 flex-1 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs"
                  />
                  <button type="submit" className="h-10 bg-[#191817] px-4 text-xs font-medium text-[#F8F7F4]">
                    Notify
                  </button>
                </div>
                {bisStatus && <p className="mt-2 text-xs text-[#4A5240]">{bisStatus}</p>}
              </form>
            )}

            {/* Garment details */}
            <dl className="mt-8 divide-y divide-[#DEDAD1] border-y border-[#DEDAD1] text-sm">
              <div className="py-4">
                <dt className="text-xs font-semibold tracking-[0.04em] text-[#191817]">Composition</dt>
                <dd className="mt-1 text-[#5C5954]">{product.fabric}</dd>
              </div>
              <div className="py-4">
                <dt className="text-xs font-semibold tracking-[0.04em] text-[#191817]">Care</dt>
                <dd className="mt-1 text-[#5C5954]">{product.care}</dd>
              </div>
              <div className="py-4">
                <dt className="text-xs font-semibold tracking-[0.04em] text-[#191817]">Fit &amp; Origin</dt>
                <dd className="mt-1 text-[#5C5954]">
                  {product.fitNote} · {product.origin}.
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-20 border-t border-[#DEDAD1] pt-14">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-display text-3xl font-normal text-[#191817]">Client reviews</h2>
            <p className="mt-2 text-sm text-[#5C5954]">
              {productReviews.length === 0
                ? 'Be the first to share thoughts on fabric drape, fit, and finish.'
                : `${productReviews.length} review${productReviews.length === 1 ? '' : 's'} · Average ${avgRating} / 5`}
            </p>

            <form onSubmit={handleReviewSubmit} className="mt-6 space-y-4 border-t border-[#DEDAD1] pt-6">
              <h3 className="text-xs font-semibold tracking-[0.04em] text-[#191817]">Write a review</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  placeholder="Your name"
                  className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs"
                />
                <select
                  value={revRating}
                  onChange={(e) => setRevRating(Number(e.target.value))}
                  aria-label="Rating"
                  className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs"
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
                className="h-10 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs"
              />
              <textarea
                required
                rows={3}
                value={revBody}
                onChange={(e) => setRevBody(e.target.value)}
                placeholder="Share notes on fit, tailoring, and fabric..."
                className="w-full border border-[#DEDAD1] bg-[#F8F7F4] p-3 text-xs"
              />
              <button
                type="submit"
                className="h-10 bg-[#191817] px-6 text-xs font-medium tracking-[0.06em] text-[#F8F7F4]"
              >
                Publish review
              </button>
              {revFeedback && <p className="text-xs text-[#4A5240]">{revFeedback}</p>}
            </form>
          </div>

          <div className="divide-y divide-[#DEDAD1] lg:col-span-7">
            {productReviews.map((review) => (
              <article key={review.id} className="py-6 first:pt-0">
                <div className="flex items-center justify-between text-xs text-[#5C5954]">
                  <span>
                    <strong className="font-medium text-[#191817]">{review.authorName}</strong>
                    {review.verifiedPurchase && <span> · Verified client</span>}
                  </span>
                  <span className="tabular-nums">{review.createdAt.slice(0, 10)}</span>
                </div>
                <p className="mt-2 text-sm font-medium text-[#191817]">
                  {'★'.repeat(review.rating)}
                  {'☆'.repeat(5 - review.rating)} · {review.title}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#5C5954]">{review.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Related products */}
      {related.length > 0 && (
        <section className="mt-20 border-t border-[#DEDAD1] pt-14">
          <h2 className="font-display text-3xl font-normal text-[#191817]">Pair with</h2>
          <div className="mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                isWishlisted={false}
                onOpenProduct={onOpenProduct}
                onToggleWishlist={onToggleWishlist}
                onQuickAdd={onAddToBag}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recently viewed */}
      {recentOthers.length > 0 && (
        <section className="mt-16 border-t border-[#DEDAD1] pt-12">
          <h2 className="font-display text-2xl font-normal text-[#191817]">Recently viewed</h2>
          <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-3">
            {recentOthers.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenProduct(p)}
                className="flex items-center gap-4 text-left hover:opacity-75"
              >
                <div className="h-20 w-16 shrink-0 overflow-hidden bg-[#F0EEE9]">
                  <ProductImage src={p.images[0] || ''} alt={p.name} objectPosition={p.objectPosition} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#191817]">{p.name}</p>
                  <p className="mt-0.5 text-xs tabular-nums text-[#5C5954]">{formatMoney(p.priceCents)}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
