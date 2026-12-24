import { Minus, Plus, Trash2, X } from 'lucide-react';
import { useEffect } from 'react';
import { formatMoney } from '../lib/commerce';
import type { HydratedCartItem, PricingSummary } from '../types';
import { ProductImage } from './ProductImage';

interface CartDrawerProps {
  open: boolean;
  items: HydratedCartItem[];
  pricing: PricingSummary;
  onClose: () => void;
  onUpdateQty: (productId: string, variantId: string, quantity: number) => void;
  onRemoveItem: (productId: string, variantId: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  pricing,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
}: CartDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const progress =
    pricing.freeShippingThresholdCents > 0
      ? Math.min(
          100,
          Math.round(
            ((pricing.freeShippingThresholdCents - pricing.remainingForFreeShippingCents) /
              pricing.freeShippingThresholdCents) *
              100,
          ),
        )
      : 100;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping bag">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close shopping bag backdrop"
        className="flex-1 bg-[#191817]/40 backdrop-blur-[1px]"
      />

      <aside className="flex h-full w-full max-w-md flex-col bg-[#F8F7F4] text-[#191817] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#DEDAD1] px-6 py-5">
          <h2 className="font-display text-2xl font-medium">
            Shopping Bag <span className="font-sans text-sm text-[#5C5954] tabular-nums">({items.reduce((s, i) => s + i.quantity, 0)})</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center hover:bg-[#F0EEE9]"
            aria-label="Close bag"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        {/* Free shipping indicator */}
        <div className="border-b border-[#DEDAD1] bg-[#F0EEE9]/70 px-6 py-3.5">
          <p className="text-xs text-[#5C5954]">
            {pricing.remainingForFreeShippingCents === 0 && items.length > 0
              ? 'Complimentary express shipping unlocked.'
              : `Add ${formatMoney(pricing.remainingForFreeShippingCents)} more for complimentary shipping.`}
          </p>
          <div className="mt-2 h-[2px] w-full bg-[#DEDAD1]">
            <div
              className="h-full bg-[#4A5240] transition-all duration-300"
              style={{ width: `${items.length === 0 ? 0 : progress}%` }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="font-display text-2xl text-[#191817]">Your bag is empty</p>
              <p className="mt-2 max-w-[26ch] text-sm text-[#5C5954]">
                Explore tailored outerwear, mulberry silk, and seasonal essentials.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 border border-[#191817] px-6 py-3 text-xs font-medium tracking-[0.06em] text-[#191817] hover:bg-[#191817] hover:text-[#F8F7F4]"
              >
                Continue shopping
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#DEDAD1]">
              {items.map((item) => (
                <li key={`${item.productId}-${item.variantId}`} className="flex gap-4 py-5">
                  <div className="h-28 w-[84px] shrink-0 overflow-hidden bg-[#F0EEE9]">
                    <ProductImage
                      src={item.image}
                      alt={item.productName}
                      objectPosition={item.objectPosition}
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-snug text-[#191817]">{item.productName}</p>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.productId, item.variantId)}
                          className="shrink-0 p-1 text-[#5C5954] hover:text-[#191817]"
                          aria-label={`Remove ${item.productName}`}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-[#5C5954]">
                        {item.colorName} · Size {item.size}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center border border-[#DEDAD1]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, item.variantId, item.quantity - 1)}
                          className="flex h-8 w-8 items-center justify-center hover:bg-[#F0EEE9]"
                          aria-label={`Decrease quantity for ${item.productName}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          disabled={item.quantity >= item.availableStock}
                          onClick={() => onUpdateQty(item.productId, item.variantId, item.quantity + 1)}
                          className="flex h-8 w-8 items-center justify-center hover:bg-[#F0EEE9] disabled:opacity-30"
                          aria-label={`Increase quantity for ${item.productName}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-medium tabular-nums">
                        {formatMoney(item.lineTotalCents)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-[#DEDAD1] bg-[#F8F7F4] px-6 py-5">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#5C5954]">
                <span>Subtotal</span>
                <span className="tabular-nums text-[#191817]">{formatMoney(pricing.subtotalCents)}</span>
              </div>
              <div className="flex justify-between text-[#5C5954]">
                <span>Estimated shipping</span>
                <span className="tabular-nums text-[#191817]">
                  {pricing.shippingCents === 0 ? 'Complimentary' : formatMoney(pricing.shippingCents)}
                </span>
              </div>
              <p className="pt-1 text-xs text-[#5C5954]">
                Taxes and coupon codes (try <span className="font-mono text-[#191817]">VASTRA10</span>) apply at checkout.
              </p>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="mt-5 flex h-12 w-full items-center justify-center bg-[#191817] text-xs font-medium tracking-[0.08em] text-[#F8F7F4] transition-colors hover:bg-[#2E2D2A]"
            >
              Proceed to checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
