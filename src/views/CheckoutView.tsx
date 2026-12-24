import { Check, Lock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import { formatMoney } from '../lib/commerce';
import type { HydratedCartItem, Order, PaymentMethod, PricingSummary, UserProfile } from '../types';

interface CheckoutViewProps {
  items: HydratedCartItem[];
  pricing: PricingSummary;
  user: UserProfile | null;
  couponCode: string;
  onApplyCoupon: (code: string) => void;
  onOrderConfirmed: (order: Order) => void;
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
        <h1 className="font-display text-4xl font-normal text-[#191817]">Your bag is empty</h1>
        <p className="mt-3 text-sm text-[#5C5954]">Add pieces to your bag before proceeding to checkout.</p>
        <button
          type="button"
          onClick={onReturnToShop}
          className="mt-8 bg-[#191817] px-8 py-3 text-xs font-medium tracking-[0.08em] text-[#F8F7F4]"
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
      const { order } = await api.createOrder({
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
      onOrderConfirmed(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-8 lg:px-12 lg:py-16">
      <div className="border-b border-[#DEDAD1] pb-6">
        <p className="text-xs text-[#5C5954]">VASTRA · Sandbox checkout</p>
        <h1 className="font-display mt-1 text-4xl font-normal text-[#191817]">Checkout</h1>
      </div>

      <form onSubmit={handleSubmit} className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          {/* Saved address shortcut */}
          {user && user.addresses.length > 0 && (
            <div>
              <p className="text-xs font-semibold tracking-[0.04em] text-[#191817]">Saved addresses</p>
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
                    className="border border-[#DEDAD1] p-3 text-left text-xs transition-colors hover:border-[#191817]"
                  >
                    <p className="font-medium text-[#191817]">{addr.label} · {addr.recipientName}</p>
                    <p className="mt-1 text-[#5C5954]">{addr.line1}, {addr.city}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Contact */}
          <section>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#191817]">1. Contact information</h2>
            <div className="mt-4">
              <label htmlFor="chk-email" className="block text-xs text-[#5C5954]">Email address</label>
              <input
                id="chk-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                placeholder="you@example.com"
              />
            </div>
          </section>

          {/* Shipping */}
          <section>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#191817]">2. Shipping destination</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="chk-name" className="block text-xs text-[#5C5954]">Full name</label>
                <input
                  id="chk-name"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="chk-phone" className="block text-xs text-[#5C5954]">Phone number</label>
                <input
                  id="chk-phone"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="chk-line1" className="block text-xs text-[#5C5954]">Street address</label>
                <input
                  id="chk-line1"
                  required
                  value={line1}
                  onChange={(e) => setLine1(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="chk-line2" className="block text-xs text-[#5C5954]">Apartment / Suite (optional)</label>
                <input
                  id="chk-line2"
                  value={line2}
                  onChange={(e) => setLine2(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="chk-city" className="block text-xs text-[#5C5954]">City</label>
                <input
                  id="chk-city"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="chk-state" className="block text-xs text-[#5C5954]">State / Province</label>
                <input
                  id="chk-state"
                  required
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="chk-zip" className="block text-xs text-[#5C5954]">Postal code</label>
                <input
                  id="chk-zip"
                  required
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="chk-country" className="block text-xs text-[#5C5954]">Country</label>
                <input
                  id="chk-country"
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
            </div>
          </section>

          {/* Payment */}
          <section>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#191817]">3. Payment method (Sandbox)</h2>
            <p className="mt-1.5 text-xs text-[#5C5954]">
              Test mode is active — no real card or bank charge is performed. Totals are recalculated server-side.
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
                    paymentMethod === method.id ? 'border-[#191817] bg-[#F0EEE9]' : 'border-[#DEDAD1]'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === method.id}
                    onChange={() => setPaymentMethod(method.id as PaymentMethod)}
                    className="accent-[#191817]"
                  />
                  <span>{method.label}</span>
                </label>
              ))}
            </div>

            <div className="mt-4">
              <label htmlFor="chk-notes" className="block text-xs text-[#5C5954]">Delivery note (optional)</label>
              <textarea
                id="chk-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5 w-full border border-[#DEDAD1] bg-[#F8F7F4] p-3 text-sm"
              />
            </div>
          </section>

          {error && (
            <div role="alert" className="border border-[#8B2E2E] bg-[#FBF4F4] p-4 text-xs text-[#8B2E2E]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex h-12 w-full items-center justify-center gap-2 bg-[#191817] text-xs font-medium tracking-[0.08em] text-[#F8F7F4] transition-colors hover:bg-[#2E2D2A] disabled:opacity-50"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>{submitting ? 'Confirming order...' : `Place sandbox order · ${formatMoney(pricing.totalCents)}`}</span>
          </button>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-5">
          <div className="border border-[#DEDAD1] bg-[#F0EEE9] p-6 lg:sticky lg:top-24">
            <h2 className="font-display text-2xl font-normal text-[#191817]">Order summary</h2>
            <ul className="mt-5 divide-y divide-[#DEDAD1]">
              {items.map((item) => (
                <li key={`${item.productId}-${item.variantId}`} className="flex gap-3 py-3.5">
                  <div className="h-20 w-16 shrink-0 overflow-hidden bg-[#E6E2D9]">
                    <ProductImage src={item.image} alt={item.productName} objectPosition={item.objectPosition} />
                  </div>
                  <div className="flex flex-1 justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-[#191817]">{item.productName}</p>
                      <p className="mt-1 text-[#5C5954]">
                        {item.colorName} · {item.size} · Qty {item.quantity}
                      </p>
                    </div>
                    <p className="shrink-0 tabular-nums text-[#191817]">{formatMoney(item.lineTotalCents)}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-5 border-t border-[#DEDAD1] pt-5">
              <label htmlFor="chk-coupon" className="block text-xs text-[#5C5954]">
                Promo code (try <span className="font-mono text-[#191817]">VASTRA10</span> or <span className="font-mono text-[#191817]">ATELIER50</span>)
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="chk-coupon"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  className="h-10 flex-1 border border-[#DEDAD1] bg-[#F8F7F4] px-3 font-mono text-xs uppercase"
                />
                <button
                  type="button"
                  onClick={() => onApplyCoupon(couponInput)}
                  className="h-10 border border-[#191817] px-4 text-xs font-medium text-[#191817] hover:bg-[#191817] hover:text-[#F8F7F4]"
                >
                  Apply
                </button>
              </div>
              {pricing.appliedCoupon && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-[#4A5240]">
                  <Check className="h-3.5 w-3.5" />
                  <span>{pricing.appliedCoupon.code} applied — {pricing.appliedCoupon.description}</span>
                </p>
              )}
              {pricing.couponError && <p className="mt-2 text-xs text-[#8B2E2E]">{pricing.couponError}</p>}
            </div>

            <dl className="mt-5 space-y-2 border-t border-[#DEDAD1] pt-5 text-sm">
              <div className="flex justify-between text-[#5C5954]">
                <dt>Subtotal</dt>
                <dd className="tabular-nums text-[#191817]">{formatMoney(pricing.subtotalCents)}</dd>
              </div>
              {pricing.discountCents > 0 && (
                <div className="flex justify-between text-[#4A5240]">
                  <dt>Discount</dt>
                  <dd className="tabular-nums">−{formatMoney(pricing.discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between text-[#5C5954]">
                <dt>Shipping</dt>
                <dd className="tabular-nums text-[#191817]">
                  {pricing.shippingCents === 0 ? 'Complimentary' : formatMoney(pricing.shippingCents)}
                </dd>
              </div>
              <div className="flex justify-between text-[#5C5954]">
                <dt>Estimated tax (8%)</dt>
                <dd className="tabular-nums text-[#191817]">{formatMoney(pricing.taxCents)}</dd>
              </div>
              <div className="flex justify-between border-t border-[#DEDAD1] pt-3 text-base font-medium text-[#191817]">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatMoney(pricing.totalCents)}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </form>
    </div>
  );
}

export function OrderConfirmationView({
  order,
  onContinue,
  onTrack,
}: {
  order: Order;
  onContinue: () => void;
  onTrack: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-8">
      <div className="border border-[#DEDAD1] bg-[#F0EEE9] p-8 sm:p-10">
        <p className="text-xs font-medium tracking-[0.08em] text-[#4A5240]">Order confirmed (Sandbox)</p>
        <h1 className="font-display mt-2 text-4xl font-normal text-[#191817]">
          Thank you, {order.shippingAddress.recipientName}
        </h1>
        <p className="mt-3 text-sm text-[#5C5954]">
          Order <span className="font-mono text-[#191817]">{order.orderNumber}</span> has been recorded for{' '}
          <span className="text-[#191817]">{order.customerEmail}</span>. Payment reference:{' '}
          <span className="font-mono text-[#191817]">{order.paymentRef}</span>.
        </p>

        <div className="mt-8 divide-y divide-[#DEDAD1] border-y border-[#DEDAD1]">
          {order.items.map((item) => (
            <div key={`${item.productId}-${item.variantId}`} className="flex justify-between py-3 text-sm">
              <span>
                {item.productName} · {item.colorName} / {item.size} × {item.quantity}
              </span>
              <span className="tabular-nums">{formatMoney(item.unitPriceCents * item.quantity)}</span>
            </div>
          ))}
        </div>

        <dl className="mt-5 space-y-1.5 text-sm">
          <div className="flex justify-between text-[#5C5954]">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{formatMoney(order.subtotalCents)}</dd>
          </div>
          {order.discountCents > 0 && (
            <div className="flex justify-between text-[#4A5240]">
              <dt>Discount ({order.couponCode})</dt>
              <dd className="tabular-nums">−{formatMoney(order.discountCents)}</dd>
            </div>
          )}
          <div className="flex justify-between text-[#5C5954]">
            <dt>Shipping</dt>
            <dd className="tabular-nums">{order.shippingCents === 0 ? 'Complimentary' : formatMoney(order.shippingCents)}</dd>
          </div>
          <div className="flex justify-between text-[#5C5954]">
            <dt>Tax</dt>
            <dd className="tabular-nums">{formatMoney(order.taxCents)}</dd>
          </div>
          <div className="flex justify-between border-t border-[#DEDAD1] pt-3 font-medium text-[#191817]">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatMoney(order.totalCents)}</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onTrack}
            className="bg-[#191817] px-6 py-3 text-xs font-medium tracking-[0.08em] text-[#F8F7F4]"
          >
            Track order
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="border border-[#191817] px-6 py-3 text-xs font-medium tracking-[0.08em] text-[#191817]"
          >
            Continue shopping
          </button>
        </div>
      </div>
    </div>
  );
}
