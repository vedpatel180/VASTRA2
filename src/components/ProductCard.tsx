import { ArrowRight, Heart, Plus } from 'lucide-react';
import { memo } from 'react';
import { getTotalStock } from '../lib/commerce';
import { useLocale } from '../lib/locale-context';
import type { Product } from '../types';
import { ProductImage } from './ProductImage';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  isCompared?: boolean;
  onOpenProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onQuickAdd: (productId: string, variantId: string) => void;
  onToggleCompare?: (productId: string) => void;
}

export const ProductCard = memo(function ProductCard({
  product,
  isWishlisted,
  isCompared = false,
  onOpenProduct,
  onToggleWishlist,
  onQuickAdd,
  onToggleCompare,
}: ProductCardProps) {
  const { money, tr } = useLocale();
  const firstAvailable = product.variants.find((v) => v.stock > 0);
  const totalStock = getTotalStock(product);
  const tagLabel = totalStock === 0 ? 'Sold out' : product.isSale ? 'Archive' : product.isNew ? 'New' : null;

  return (
    <article className="group flex flex-col border border-[#262421] bg-[#141413] p-3 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#C7A683]/45">
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#141413]">
        <button
          type="button"
          onClick={() => onOpenProduct(product)}
          className="block h-full w-full text-left"
          aria-label={`View ${product.name}`}
        >
          <ProductImage
            src={product.images[0] || ''}
            alt={`${product.name} — ${product.fabric}`}
            objectPosition={product.objectPosition}
            fit={product.category === 'Accessories' || product.category === 'Footwear' ? 'contain' : 'cover'}
            className={product.category === 'Accessories' || product.category === 'Footwear' ? 'p-2' : ''}
            zoom
          />
        </button>

        {/* Wishlist affordance */}
        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={isWishlisted}
          className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center bg-[#0C0C0B]/85 text-[#F5F2EC] backdrop-blur-[2px] transition-colors hover:bg-[#F5F2EC] hover:text-[#0C0C0B]"
        >
          <Heart className="h-4 w-4" strokeWidth={1.5} fill={isWishlisted ? 'currentColor' : 'none'} />
        </button>

        {/* Subtle single quick-add trigger on hover / focus-within */}
        {firstAvailable && (
          <button
            type="button"
            onClick={() => onQuickAdd(product.id, firstAvailable.id)}
            className="absolute inset-x-3 bottom-3 flex h-10 translate-y-2 items-center justify-center gap-2 bg-[#0C0C0B]/92 text-xs font-medium tracking-[0.05em] text-[#F5F2EC] opacity-0 backdrop-blur-[2px] transition-all duration-200 hover:bg-[#F5F2EC] hover:text-[#0C0C0B] group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100"
            aria-label={`Quick add ${product.name} size ${firstAvailable.size} to bag`}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>
              {tr.quickAdd} · {firstAvailable.size}
            </span>
          </button>
        )}
      </div>

      {/* Zero-pill unboxed metadata & clean field order */}
      <div className="mt-4 flex flex-1 flex-col px-1 pb-1">
        <div className="flex items-center justify-between gap-2 text-xs text-[#A49E95]">
          <span>
            {product.category}
            <span aria-hidden="true"> · </span>
            {product.collection}
          </span>
          {tagLabel && <span className="shrink-0 text-[#C7A683]">{tagLabel}</span>}
        </div>

        <div className="mt-1.5 flex items-baseline justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpenProduct(product)}
            className="text-left text-[15px] font-medium leading-snug text-[#F5F2EC] transition-colors hover:text-[#C7A683]"
          >
            {product.name}
          </button>
          <div className="shrink-0 text-right tabular-nums">
            <span className="text-[14px] font-medium text-[#F5F2EC]">
              {money(product.priceCents)}
            </span>
            {product.compareAtCents && product.compareAtCents > product.priceCents && (
              <span className="ml-2 text-xs text-[#8C857A] line-through">
                {money(product.compareAtCents)}
              </span>
            )}
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-[#262421] pt-3">
          {onToggleCompare ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#A49E95] hover:text-[#F5F2EC]">
              <input
                type="checkbox"
                checked={isCompared}
                onChange={() => onToggleCompare(product.id)}
                className="h-3.5 w-3.5 accent-[#C7A683]"
              />
              <span>Compare</span>
            </label>
          ) : (
            <span className="text-[11px] text-[#A49E95]">{product.origin}</span>
          )}
          <button
            type="button"
            onClick={() => onOpenProduct(product)}
            aria-label={`Inspect ${product.name}`}
            className="text-[#A49E95] transition-all group-hover:translate-x-0.5 group-hover:text-[#C7A683] rtl:rotate-180"
          >
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </article>
  );
});

