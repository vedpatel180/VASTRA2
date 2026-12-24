import { Minus, Plus, Trash2, X } from 'lucide-react';
import { useEffect } from 'react';
import { CURRENCY_LIST, type SupportedCurrency } from '../lib/i18n';
import { useLocale } from '../lib/locale-context';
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
  const { currency, setCurrency, money, tr } = useLocale();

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
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={tr.shoppingBag}>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close shopping bag backdrop"
        className="flex-1 bg-black/65 backdrop-blur-[2px]"
      />

      <aside className="flex h-full w-full max-w-md flex-col border-l border-[#262421] bg-[#141413] text-[#F5F2EC] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#262421] px-6 py-5">
          <h2 className="font-display text-2xl font-medium text-[#F5F2EC]">
            {tr.shoppingBag}{' '}
            <span className="font-sans text-sm text-[#A49E95] tabular-nums">
              ({items.reduce((s, i) => s + i.quantity, 0)})
            </span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center text-[#F5F2EC] hover:bg-[#1C1B19]"
            aria-label="Close bag"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        {/* Free shipping indicator */}
        <div className="border-b border-[#262421] bg-[#1C1B19]/70 px-6 py-3.5">
          <p className="text-xs text-[#A49E95]">
            {pricing.remainingForFreeShippingCents === 0 && items.length > 0
              ? 'Complimentary express shipping unlocked.'
              : `Add ${money(pricing.remainingForFreeShippingCents)} more for complimentary shipping.`}
          </p>
          <div className="mt-2 h-[2px] w-full bg-[#262421]">
            <div
              className="h-full bg-[#C7A683] transition-all duration-300"
              style={{ width: `${items.length === 0 ? 0 : progress}%` }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="font-display text-2xl text-[#F5F2EC]">{tr.emptyBag}</p>
              <p className="mt-2 max-w-[26ch] text-sm text-[#A49E95]">
                Explore tailored outerwear, mulberry silk, and seasonal essentials.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 border border-[#F5F2EC] px-6 py-3 text-xs font-medium tracking-[0.06em] text-[#F5F2EC] transition-colors hover:bg-[#F5F2EC] hover:text-[#0C0C0B]"
              >
                {tr.continueShopping}
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#262421]">
              {items.map((item) => (
                <li key={`${item.productId}-${item.variantId}`} className="flex gap-4 py-5">
                  <div className="h-28 w-[84px] shrink-0 overflow-hidden bg-[#1C1B19]">
                    <ProductImage
                      src={item.image}
                      alt={item.productName}
                      objectPosition={item.objectPosition}
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-snug text-[#F5F2EC]">{item.productName}</p>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.productId, item.variantId)}
                          className="shrink-0 p-1 text-[#A49E95] hover:text-[#F5F2EC]"
                          aria-label={`Remove ${item.productName}`}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-[#A49E95]">
                        {item.colorName} · Size {item.size}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center border border-[#262421]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, item.variantId, item.quantity - 1)}
                          className="flex h-8 w-8 items-center justify-center hover:bg-[#1C1B19]"
                          aria-label={`Decrease quantity for ${item.productName}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          disabled={item.quantity >= item.availableStock}
                          onClick={() => onUpdateQty(item.productId, item.variantId, item.quantity + 1)}
                          className="flex h-8 w-8 items-center justify-center hover:bg-[#1C1B19] disabled:opacity-30"
                          aria-label={`Increase quantity for ${item.productName}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-medium tabular-nums text-[#F5F2EC]">
                        {money(item.lineTotalCents)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-[#262421] bg-[#141413] px-6 py-5">
            <div className="mb-3 flex items-center justify-between gap-2 text-xs text-[#A49E95]">
              <span>{tr.currency}</span>
              <select
                aria-label="Bag currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="h-8 border border-[#262421] bg-[#0C0C0B] px-2 text-xs text-[#F5F2EC]"
              >
                {CURRENCY_LIST.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#A49E95]">
                <span>{tr.subtotal}</span>
                <span className="tabular-nums text-[#F5F2EC]">{money(pricing.subtotalCents)}</span>
              </div>
              <div className="flex justify-between text-[#A49E95]">
                <span>{tr.shipping}</span>
                <span className="tabular-nums text-[#F5F2EC]">
                  {pricing.shippingCents === 0 ? tr.complimentary : money(pricing.shippingCents)}
                </span>
              </div>
              <p className="pt-1 text-xs text-[#A49E95]">
                Taxes and coupon codes (try <span className="font-mono text-[#C7A683]">VASTRA10</span>) apply at checkout.
              </p>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="mt-5 flex h-12 w-full items-center justify-center bg-[#F5F2EC] text-xs font-medium tracking-[0.08em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC]"
            >
              {tr.proceedCheckout}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

