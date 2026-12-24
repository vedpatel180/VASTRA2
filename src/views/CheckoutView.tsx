import { Check, Lock, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import { CURRENCY_LIST, type SupportedCurrency } from '../lib/i18n';
import { useLocale } from '../lib/locale-context';
import type { EmailDeliveryInfo, HydratedCartItem, Order, PaymentMethod, PricingSummary, UserProfile } from '../types';

interface CheckoutViewProps {
  items: HydratedCartItem[];
  pricing: PricingSummary;
  user: UserProfile | null;
  couponCode: string;
  onApplyCoupon: (code: string) => void;
  onOrderConfirmed: (order: Order, emailDelivery?: EmailDeliveryInfo) => void;
  onReturnToShop: () => void;
}

export function CheckoutView({
  items,
  pricing,
  user,
  couponCode,
  onApplyCoupon,
  onOrderConfirmed,
  onReturnToShop,
}: CheckoutViewProps) {
  const { currency, setCurrency, money, tr } = useLocale();
  const defaultAddr = user?.addresses.find((a) => a.isDefault) || user?.addresses[0];

  const [email, setEmail] = useState(user?.email || '');
  const [recipientName, setRecipientName] = useState(defaultAddr?.recipientName || user?.fullName || '');
  const [phone, setPhone] = useState(defaultAddr?.phone || user?.phone || '');
  const [line1, setLine1] = useState(defaultAddr?.line1 || '');
  const [line2, setLine2] = useState(defaultAddr?.line2 || '');
  const [city, setCity] = useState(defaultAddr?.city || '');
  const [state, setState] = useState(defaultAddr?.state || '');
  const [postalCode, setPostalCode] = useState(defaultAddr?.postalCode || '');
  const [country, setCountry] = useState(defaultAddr?.country || 'United States');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card_sandbox');
  const [couponInput, setCouponInput] = useState(couponCode);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [idempotencyKey] = useState(() => `chk-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-display text-4xl font-normal text-[#F2EFE9]">{tr.emptyBag}</h1>
        <p className="mt-3 text-sm text-[#A6A096]">Add pieces to your bag before proceeding to checkout.</p>
        <button
          type="button"
          onClick={onReturnToShop}
          className="mt-8 bg-[#F2EFE9] px-8 py-3 text-xs font-medium tracking-[0.08em] text-[#0E0D0C]"
        >
          Browse collection
        </button>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { order, emailDelivery } = await api.createOrder({
        idempotencyKey,
        customerEmail: email,
        shippingAddress: {
          label: 'Shipping',
          recipientName,
          phone,
          line1,
          line2,
          city,
          state,
          postalCode,
          country,
        },
        items: items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
        couponCode: couponCode || undefined,
        paymentMethod,
        notes,
      });
      onOrderConfirmed(order, emailDelivery);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete order.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'mt-1.5 h-11 w-full border border-[#2B2925] bg-[#161513] px-3 text-sm text-[#F2EFE9] placeholder:text-[#8C857A] focus:border-[#C7B08B] focus:outline-none';

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-8 lg:px-12 lg:py-16">
      <div className="border-b border-[#2B2925] pb-6">
        <p className="text-xs text-[#C7B08B]">VASTRA · Sandbox checkout</p>
        <h1 className="font-display mt-1 text-4xl font-normal text-[#F2EFE9]">Checkout</h1>
      </div>

      <form onSubmit={handleSubmit} className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          {/* Saved address shortcut */}
          {user && user.addresses.length > 0 && (
            <div>
              <p className="text-xs font-semibold tracking-[0.04em] text-[#F2EFE9]">Saved addresses</p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {user.addresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setRecipientName(addr.recipientName);
                      setPhone(addr.phone);
                      setLine1(addr.line1);
                      setLine2(addr.line2 || '');
                      setCity(addr.city);
                      setState(addr.state);
                      setPostalCode(addr.postalCode);
                      setCountry(addr.country);
                    }}
                    className="border border-[#2B2925] bg-[#161513] p-3 text-left text-xs transition-colors hover:border-[#C7B08B]"
                  >
                    <p className="font-medium text-[#F2EFE9]">{addr.label} · {addr.recipientName}</p>
                    <p className="mt-1 text-[#A6A096]">{addr.line1}, {addr.city}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Contact */}
          <section>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F2EFE9]">1. Contact information</h2>
            <p className="mt-1 text-xs text-[#A6A096]">
              Order confirmation will be sent to this email{user && user.email !== email ? ` and your account email (${user.email})` : ''}.
            </p>
            <div className="mt-4">
              <label htmlFor="chk-email" className="block text-xs text-[#A6A096]">Email address</label>
              <input
                id="chk-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="you@example.com"
              />
            </div>
          </section>

          {/* Shipping */}
          <section>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F2EFE9]">2. Shipping destination</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="chk-name" className="block text-xs text-[#A6A096]">Full name</label>
                <input id="chk-name" required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="chk-phone" className="block text-xs text-[#A6A096]">Phone number</label>
                <input id="chk-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="chk-line1" className="block text-xs text-[#A6A096]">Street address</label>
                <input id="chk-line1" required value={line1} onChange={(e) => setLine1(e.target.value)} className={inputClass} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="chk-line2" className="block text-xs text-[#A6A096]">Apartment / Suite (optional)</label>
                <input id="chk-line2" value={line2} onChange={(e) => setLine2(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="chk-city" className="block text-xs text-[#A6A096]">City</label>
                <input id="chk-city" required value={city} onChange={(e) => setCity(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="chk-state" className="block text-xs text-[#A6A096]">State / Province</label>
                <input id="chk-state" required value={state} onChange={(e) => setState(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="chk-zip" className="block text-xs text-[#A6A096]">Postal code</label>
                <input id="chk-zip" required value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="chk-country" className="block text-xs text-[#A6A096]">Country</label>
                <input id="chk-country" required value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass} />
              </div>
            </div>
          </section>

          {/* Payment */}
          <section>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F2EFE9]">3. Payment method (Sandbox)</h2>
            <p className="mt-1.5 text-xs text-[#A6A096]">
              Test mode is active — no real card or bank charge is performed. Totals are recalculated server-side in USD base.
            </p>
            <div className="mt-4 space-y-2.5">
              {[
                { id: 'card_sandbox', label: 'Credit / Debit Card (Sandbox test)' },
                { id: 'upi_sandbox', label: 'UPI / Net Banking (Sandbox test)' },
                { id: 'cod', label: 'Cash on Delivery (COD)' },
              ].map((method) => (
                <label
                  key={method.id}
                  className={`flex cursor-pointer items-center gap-3 border p-4 text-sm transition-colors ${
                    paymentMethod === method.id ? 'border-[#C7B08B] bg-[#1E1C19] text-[#F2EFE9]' : 'border-[#2B2925] bg-[#161513] text-[#A6A096]'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === method.id}
                    onChange={() => setPaymentMethod(method.id as PaymentMethod)}
                    className="accent-[#C7B08B]"
                  />
                  <span>{method.label}</span>
                </label>
              ))}
            </div>

            <div className="mt-4">
              <label htmlFor="chk-notes" className="block text-xs text-[#A6A096]">Delivery note (optional)</label>
              <textarea
                id="chk-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5 w-full border border-[#2B2925] bg-[#161513] p-3 text-sm text-[#F2EFE9] focus:border-[#C7B08B] focus:outline-none"
              />
            </div>
          </section>

          {error && (
            <div role="alert" className="border border-[#E07A7A]/60 bg-[#261818] p-4 text-xs text-[#E07A7A]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex h-12 w-full items-center justify-center gap-2 bg-[#F2EFE9] text-xs font-medium tracking-[0.08em] text-[#0E0D0C] transition-colors hover:bg-[#DDD7CC] disabled:opacity-50"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>{submitting ? 'Confirming order...' : `Place sandbox order · ${money(pricing.totalCents)}`}</span>
          </button>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-5">
          <div className="border border-[#2B2925] bg-[#161513] p-6 lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-normal text-[#F2EFE9]">Order summary</h2>
              <select
                aria-label="Display currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="h-8 border border-[#2B2925] bg-[#0E0D0C] px-2 text-xs text-[#F2EFE9]"
              >
                {CURRENCY_LIST.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
            <ul className="mt-5 divide-y divide-[#2B2925]">
              {items.map((item) => (
                <li key={`${item.productId}-${item.variantId}`} className="flex gap-3 py-3.5">
                  <div className="h-20 w-16 shrink-0 overflow-hidden bg-[#1E1C19]">
                    <ProductImage src={item.image} alt={item.productName} objectPosition={item.objectPosition} />
                  </div>
                  <div className="flex flex-1 justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-[#F2EFE9]">{item.productName}</p>
                      <p className="mt-1 text-[#A6A096]">
                        {item.colorName} · {item.size} · Qty {item.quantity}
                      </p>
                    </div>
                    <p className="shrink-0 tabular-nums text-[#F2EFE9]">{money(item.lineTotalCents)}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-5 border-t border-[#2B2925] pt-5">
              <label htmlFor="chk-coupon" className="block text-xs text-[#A6A096]">
                Promo code (try <span className="font-mono text-[#C7B08B]">VASTRA10</span> or <span className="font-mono text-[#C7B08B]">ATELIER50</span>)
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="chk-coupon"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  className="h-10 flex-1 border border-[#2B2925] bg-[#0E0D0C] px-3 font-mono text-xs uppercase text-[#F2EFE9] placeholder:text-[#8C857A]"
                />
                <button
                  type="button"
                  onClick={() => onApplyCoupon(couponInput)}
                  className="h-10 border border-[#F2EFE9] px-4 text-xs font-medium text-[#F2EFE9] transition-colors hover:bg-[#F2EFE9] hover:text-[#0E0D0C]"
                >
                  Apply
                </button>
              </div>
              {pricing.appliedCoupon && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-[#C7B08B]">
                  <Check className="h-3.5 w-3.5" />
                  <span>{pricing.appliedCoupon.code} applied — {pricing.appliedCoupon.description}</span>
                </p>
              )}
              {pricing.couponError && <p className="mt-2 text-xs text-[#E07A7A]">{pricing.couponError}</p>}
            </div>

            <dl className="mt-5 space-y-2 border-t border-[#2B2925] pt-5 text-sm">
              <div className="flex justify-between text-[#A6A096]">
                <dt>{tr.subtotal}</dt>
                <dd className="tabular-nums text-[#F2EFE9]">{money(pricing.subtotalCents)}</dd>
              </div>
              {pricing.discountCents > 0 && (
                <div className="flex justify-between text-[#C7B08B]">
                  <dt>Discount</dt>
                  <dd className="tabular-nums">−{money(pricing.discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between text-[#A6A096]">
                <dt>{tr.shipping}</dt>
                <dd className="tabular-nums text-[#F2EFE9]">
                  {pricing.shippingCents === 0 ? tr.complimentary : money(pricing.shippingCents)}
                </dd>
              </div>
              <div className="flex justify-between text-[#A6A096]">
                <dt>{tr.tax}</dt>
                <dd className="tabular-nums text-[#F2EFE9]">{money(pricing.taxCents)}</dd>
              </div>
              <div className="flex justify-between border-t border-[#2B2925] pt-3 text-base font-medium text-[#F2EFE9]">
                <dt>{tr.total}</dt>
                <dd className="tabular-nums">{money(pricing.totalCents)}</dd>
              </div>
              {currency !== 'USD' && (
                <p className="pt-1 text-[11px] text-[#8C857A]">
                  Converted from USD base (${(pricing.totalCents / 100).toFixed(2)}) at reference rate.
                </p>
              )}
            </dl>
          </div>
        </aside>
      </form>
    </div>
  );
}

export function OrderConfirmationView({
  order,
  emailDelivery,
  onContinue,
  onTrack,
}: {
  order: Order;
  emailDelivery?: EmailDeliveryInfo | null;
  onContinue: () => void;
  onTrack: () => void;
}) {
  const { money } = useLocale();

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-8">
      <div className="border border-[#2B2925] bg-[#161513] p-8 sm:p-10">
        <p className="text-xs font-medium tracking-[0.08em] text-[#C7B08B]">Order confirmed (Sandbox)</p>
        <h1 className="font-display mt-2 text-4xl font-normal text-[#F2EFE9]">
          Thank you, {order.shippingAddress.recipientName}
        </h1>
        <p className="mt-3 text-sm text-[#A6A096]">
          Order <span className="font-mono text-[#F2EFE9]">{order.orderNumber}</span> has been recorded for{' '}
          <span className="text-[#F2EFE9]">{order.customerEmail}</span>. Payment reference:{' '}
          <span className="font-mono text-[#F2EFE9]">{order.paymentRef}</span>.
        </p>

        {emailDelivery && (
          <div
            role="status"
            className={`mt-6 flex items-start gap-3 border p-4 text-xs ${
              emailDelivery.sent
                ? 'border-[#6B785A] bg-[#1A1F16] text-[#D8E2C8]'
                : 'border-[#C7B08B]/50 bg-[#1E1C19] text-[#E6E2D9]'
            }`}
          >
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#C7B08B]" strokeWidth={1.5} />
            <div className="space-y-1">
              <p className="font-medium text-[#F2EFE9]">
                {emailDelivery.sent
                  ? `Confirmation email sent to ${emailDelivery.to}`
                  : `Email receipt prepared for ${emailDelivery.to}`}
              </p>
              <p className="text-[#A6A096]">{emailDelivery.note}</p>
            </div>
          </div>
        )}

        <div className="mt-8 divide-y divide-[#2B2925] border-y border-[#2B2925]">
          {order.items.map((item) => (
            <div key={`${item.productId}-${item.variantId}`} className="flex justify-between py-3 text-sm text-[#F2EFE9]">
              <span>
                {item.productName} · {item.colorName} / {item.size} × {item.quantity}
              </span>
              <span className="tabular-nums">{money(item.unitPriceCents * item.quantity)}</span>
            </div>
          ))}
        </div>

        <dl className="mt-5 space-y-1.5 text-sm">
          <div className="flex justify-between text-[#A6A096]">
            <dt>Subtotal</dt>
            <dd className="tabular-nums text-[#F2EFE9]">{money(order.subtotalCents)}</dd>
          </div>
          {order.discountCents > 0 && (
            <div className="flex justify-between text-[#C7B08B]">
              <dt>Discount ({order.couponCode})</dt>
              <dd className="tabular-nums">−{money(order.discountCents)}</dd>
            </div>
          )}
          <div className="flex justify-between text-[#A6A096]">
            <dt>Shipping</dt>
            <dd className="tabular-nums text-[#F2EFE9]">
              {order.shippingCents === 0 ? 'Complimentary' : money(order.shippingCents)}
            </dd>
          </div>
          <div className="flex justify-between text-[#A6A096]">
            <dt>Tax</dt>
            <dd className="tabular-nums text-[#F2EFE9]">{money(order.taxCents)}</dd>
          </div>
          <div className="flex justify-between border-t border-[#2B2925] pt-3 font-medium text-[#F2EFE9]">
            <dt>Total</dt>
            <dd className="tabular-nums">{money(order.totalCents)}</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onTrack}
            className="bg-[#F2EFE9] px-6 py-3 text-xs font-medium tracking-[0.08em] text-[#0E0D0C]"
          >
            Track order
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="border border-[#F2EFE9] px-6 py-3 text-xs font-medium tracking-[0.08em] text-[#F2EFE9]"
          >
            Continue shopping
          </button>
        </div>
      </div>
    </div>
  );
}

