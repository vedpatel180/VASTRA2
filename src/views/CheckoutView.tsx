import { Check, Download, FileText, Lock, Mail, RefreshCw } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { OrderActionPanel } from '../components/OrderActionPanel';
import { OrderReceiptModal } from '../components/OrderReceiptModal';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import { CURRENCY_LIST, type SupportedCurrency } from '../lib/i18n';
import { useLocale } from '../lib/locale-context';
import { downloadOrderReceiptWithSaveDialog } from '../lib/receipt';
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
        <h1 className="font-display text-4xl font-normal text-[#F5F2EC]">{tr.emptyBag}</h1>
        <p className="mt-3 text-sm text-[#A49E95]">Add pieces to your bag before proceeding to checkout.</p>
        <button
          type="button"
          onClick={onReturnToShop}
          className="mt-8 bg-[#F5F2EC] px-8 py-3 text-xs font-medium tracking-[0.08em] text-[#0C0C0B]"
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
        couponCode: pricing.appliedCoupon ? pricing.appliedCoupon.code : undefined,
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
    'mt-1.5 h-11 w-full border border-[#262421] bg-[#141413] px-3 text-sm text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none';

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-8 lg:px-12 lg:py-16">
      <div className="border-b border-[#262421] pb-6">
        <p className="text-xs text-[#C7A683]">VASTRA · Sandbox checkout</p>
        <h1 className="font-display mt-1 text-4xl font-normal text-[#F5F2EC]">Checkout</h1>
      </div>

      <form onSubmit={handleSubmit} className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          {/* Saved address shortcut */}
          {user && user.addresses.length > 0 && (
            <div>
              <p className="text-xs font-semibold tracking-[0.04em] text-[#F5F2EC]">Saved addresses</p>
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
                    className="border border-[#262421] bg-[#141413] p-3 text-left text-xs transition-colors hover:border-[#C7A683]"
                  >
                    <p className="font-medium text-[#F5F2EC]">{addr.label} · {addr.recipientName}</p>
                    <p className="mt-1 text-[#A49E95]">{addr.line1}, {addr.city}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Contact */}
          <section>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">1. Contact information</h2>
            <p className="mt-1 text-xs text-[#A49E95]">
              Order confirmation will be sent to this email{user && user.email && user.email !== email ? ` and your account email (${user.email})` : ''}.
            </p>
            <div className="mt-4">
              <label htmlFor="chk-email" className="block text-xs text-[#A49E95]">Email address</label>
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
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">2. Shipping destination</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="chk-name" className="block text-xs text-[#A49E95]">Full name</label>
                <input id="chk-name" required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="chk-phone" className="block text-xs text-[#A49E95]">Phone number</label>
                <input id="chk-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="chk-line1" className="block text-xs text-[#A49E95]">Street address</label>
                <input id="chk-line1" required value={line1} onChange={(e) => setLine1(e.target.value)} className={inputClass} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="chk-line2" className="block text-xs text-[#A49E95]">Apartment / Suite (optional)</label>
                <input id="chk-line2" value={line2} onChange={(e) => setLine2(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="chk-city" className="block text-xs text-[#A49E95]">City</label>
                <input id="chk-city" required value={city} onChange={(e) => setCity(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="chk-state" className="block text-xs text-[#A49E95]">State / Province</label>
                <input id="chk-state" required value={state} onChange={(e) => setState(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="chk-zip" className="block text-xs text-[#A49E95]">Postal code</label>
                <input id="chk-zip" required value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="chk-country" className="block text-xs text-[#A49E95]">Country</label>
                <input id="chk-country" required value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass} />
              </div>
            </div>
          </section>

          {/* Payment */}
          <section>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">3. Payment method (Sandbox)</h2>
            <p className="mt-1.5 text-xs text-[#A49E95]">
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
                    paymentMethod === method.id ? 'border-[#C7A683] bg-[#1C1B19] text-[#F5F2EC]' : 'border-[#262421] bg-[#141413] text-[#A49E95]'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === method.id}
                    onChange={() => setPaymentMethod(method.id as PaymentMethod)}
                    className="accent-[#C7A683]"
                  />
                  <span>{method.label}</span>
                </label>
              ))}
            </div>

            <div className="mt-4">
              <label htmlFor="chk-notes" className="block text-xs text-[#A49E95]">Delivery note (optional)</label>
              <textarea
                id="chk-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5 w-full border border-[#262421] bg-[#141413] p-3 text-sm text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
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
            className="flex h-12 w-full items-center justify-center gap-2 bg-[#F5F2EC] text-xs font-medium tracking-[0.08em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:opacity-50"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>{submitting ? 'Confirming order...' : `Place sandbox order · ${money(pricing.totalCents)}`}</span>
          </button>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-5">
          <div className="border border-[#262421] bg-[#141413] p-6 lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-normal text-[#F5F2EC]">Order summary</h2>
              <select
                aria-label="Display currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="h-8 border border-[#262421] bg-[#0C0C0B] px-2 text-xs text-[#F5F2EC]"
              >
                {CURRENCY_LIST.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
            <ul className="mt-5 divide-y divide-[#262421]">
              {items.map((item) => (
                <li key={`${item.productId}-${item.variantId}`} className="flex gap-3 py-3.5">
                  <div className="h-20 w-16 shrink-0 overflow-hidden bg-[#1C1B19]">
                    <ProductImage src={item.image} alt={item.productName} objectPosition={item.objectPosition} />
                  </div>
                  <div className="flex flex-1 justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-[#F5F2EC]">{item.productName}</p>
                      <p className="mt-1 text-[#A49E95]">
                        {item.colorName} · {item.size} · Qty {item.quantity}
                      </p>
                    </div>
                    <p className="shrink-0 tabular-nums text-[#F5F2EC]">{money(item.lineTotalCents)}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-5 border-t border-[#262421] pt-5">
              <label htmlFor="chk-coupon" className="block text-xs text-[#A49E95]">
                Promo code (try <span className="font-mono text-[#C7A683]">WELCOME15</span>, <span className="font-mono text-[#C7A683]">VASTRA10</span>, or <span className="font-mono text-[#C7A683]">ATELIER50</span>)
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="chk-coupon"
                  value={couponInput}
                  onChange={(e) => {
                    const next = e.target.value.toUpperCase();
                    setCouponInput(next);
                    if (error) setError('');
                    if (!next.trim() && couponCode) {
                      onApplyCoupon('');
                    }
                  }}
                  placeholder="Enter code"
                  className="h-10 flex-1 border border-[#262421] bg-[#0C0C0B] px-3 font-mono text-xs uppercase text-[#F5F2EC] placeholder:text-[#8C857A]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (error) setError('');
                    onApplyCoupon(couponInput);
                  }}
                  className="h-10 border border-[#F5F2EC] px-4 text-xs font-medium text-[#F5F2EC] transition-colors hover:bg-[#F5F2EC] hover:text-[#0C0C0B]"
                >
                  Apply
                </button>
                {(couponCode || couponInput) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCouponInput('');
                      if (error) setError('');
                      onApplyCoupon('');
                    }}
                    className="h-10 border border-[#262421] px-3 text-xs text-[#A49E95] transition-colors hover:border-[#C7A683] hover:text-[#F5F2EC]"
                  >
                    Remove
                  </button>
                )}
              </div>
              {pricing.appliedCoupon && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-[#C7A683]">
                  <Check className="h-3.5 w-3.5" />
                  <span>{pricing.appliedCoupon.code} applied — {pricing.appliedCoupon.description}</span>
                </p>
              )}
              {pricing.couponError && (
                <p className="mt-2 text-xs text-[#A49E95]">
                  {pricing.couponError} You can still place your order without a discount or clear the code.
                </p>
              )}
            </div>

            <dl className="mt-5 space-y-2 border-t border-[#262421] pt-5 text-sm">
              <div className="flex justify-between text-[#A49E95]">
                <dt>{tr.subtotal}</dt>
                <dd className="tabular-nums text-[#F5F2EC]">{money(pricing.subtotalCents)}</dd>
              </div>
              {pricing.discountCents > 0 && (
                <div className="flex justify-between text-[#C7A683]">
                  <dt>Discount</dt>
                  <dd className="tabular-nums">−{money(pricing.discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between text-[#A49E95]">
                <dt>{tr.shipping}</dt>
                <dd className="tabular-nums text-[#F5F2EC]">
                  {pricing.shippingCents === 0 ? tr.complimentary : money(pricing.shippingCents)}
                </dd>
              </div>
              <div className="flex justify-between text-[#A49E95]">
                <dt>{tr.tax}</dt>
                <dd className="tabular-nums text-[#F5F2EC]">{money(pricing.taxCents)}</dd>
              </div>
              <div className="flex justify-between border-t border-[#262421] pt-3 text-base font-medium text-[#F5F2EC]">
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
  onOrderUpdated,
  onContinue,
  onTrack,
}: {
  order: Order;
  emailDelivery?: EmailDeliveryInfo | null;
  onOrderUpdated?: (order: Order, emailDelivery?: EmailDeliveryInfo) => void;
  onContinue: () => void;
  onTrack: () => void;
}) {
  const { currency, money } = useLocale();
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadNote, setDownloadNote] = useState('');
  const [resendingEmail, setResendingEmail] = useState(false);
  const [liveEmailDelivery, setLiveEmailDelivery] = useState<EmailDeliveryInfo | null | undefined>(emailDelivery);
  const [resendError, setResendError] = useState('');

  const activeEmailDelivery = liveEmailDelivery ?? emailDelivery;

  const handleDownloadReceipt = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadNote('');
    try {
      const result = await downloadOrderReceiptWithSaveDialog(order, currency);
      if (result.status === 'saved_with_picker') {
        setDownloadNote(`Receipt saved as ${result.fileName} to your chosen folder.`);
      } else if (result.status === 'downloaded') {
        setDownloadNote(
          `Receipt downloaded as ${result.fileName}. Enable "Ask where to save each file before downloading" in your browser settings if you weren't prompted for a folder.`,
        );
      }
    } catch {
      setDownloadNote('Could not download the PDF receipt right now. Open View receipt and press Print as an alternative.');
    } finally {
      setDownloading(false);
    }
  };

  const handleResendEmail = async () => {
    if (resendingEmail) return;
    setResendingEmail(true);
    setResendError('');
    try {
      const res = await api.resendOrderEmail(order.orderNumber, order.customerEmail);
      setLiveEmailDelivery(res.emailDelivery);
      onOrderUpdated?.(order, res.emailDelivery);
    } catch (err) {
      setResendError(err instanceof Error ? err.message : 'Unable to resend confirmation email.');
    } finally {
      setResendingEmail(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-8">
      <div className="border border-[#262421] bg-[#141413] p-8 sm:p-10">
        <p className="text-xs font-medium tracking-[0.08em] text-[#C7A683]">Order confirmed (Sandbox)</p>
        <h1 className="font-display mt-2 text-4xl font-normal text-[#F5F2EC]">
          Thank you, {order.shippingAddress.recipientName}
        </h1>
        <p className="mt-3 text-sm text-[#A49E95]">
          Order <span className="font-mono text-[#F5F2EC]">{order.orderNumber}</span> has been recorded for{' '}
          <span className="text-[#F5F2EC]">{order.customerEmail}</span>. Payment reference:{' '}
          <span className="font-mono text-[#F5F2EC]">{order.paymentRef}</span>.
        </p>

        {/* Primary Bill Receipt actions — always available after ordering */}
        <div className="mt-6 flex flex-wrap items-center gap-3 border border-[#262421] bg-[#0C0C0B] p-4">
          <button
            type="button"
            onClick={() => setReceiptOpen(true)}
            className="inline-flex h-10 items-center gap-2 bg-[#F5F2EC] px-5 text-xs font-medium tracking-[0.06em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC]"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>View receipt</span>
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadReceipt()}
            className="inline-flex h-10 items-center gap-2 border border-[#C7A683] px-5 text-xs font-medium tracking-[0.06em] text-[#F5F2EC] transition-colors hover:bg-[#1C1B19] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-[#C7A683]" />
            <span>{downloading ? 'Saving PDF...' : 'Download receipt (PDF)'}</span>
          </button>
          {downloadNote && (
            <p role="status" className="w-full pt-1 text-xs leading-relaxed text-[#D7C4A8]">
              {downloadNote}
            </p>
          )}
        </div>

        {activeEmailDelivery && (
          <div
            role="status"
            className={`mt-4 border p-4 text-xs ${
              activeEmailDelivery.sent
                ? 'border-[#6B785A] bg-[#1A1F16] text-[#D8E2C8]'
                : 'border-[#C7A683]/50 bg-[#1C1B19] text-[#E6E2D9]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#C7A683]" strokeWidth={1.5} />
                <div className="space-y-1">
                  <p className="font-medium text-[#F5F2EC]">
                    {activeEmailDelivery.sent
                      ? `Confirmation email sent to ${activeEmailDelivery.to}`
                      : `Email delivery pending for ${activeEmailDelivery.to}`}
                  </p>
                  <p className="leading-relaxed text-[#A49E95]">{activeEmailDelivery.note}</p>
                  {resendError && <p className="text-[#E07A7A]">{resendError}</p>}
                </div>
              </div>
              <button
                type="button"
                disabled={resendingEmail}
                onClick={() => void handleResendEmail()}
                className="inline-flex shrink-0 items-center gap-1.5 border border-[#C7A683]/50 px-3 py-1.5 text-[11px] font-medium text-[#F5F2EC] transition-colors hover:border-[#C7A683] hover:bg-[#262421] disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${resendingEmail ? 'animate-spin' : ''}`} />
                <span>{resendingEmail ? 'Sending...' : 'Resend email'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="mt-8 divide-y divide-[#262421] border-y border-[#262421]">
          {order.items.map((item) => (
            <div key={`${item.productId}-${item.variantId}`} className="flex justify-between py-3 text-sm text-[#F5F2EC]">
              <span>
                {item.productName} · {item.colorName} / {item.size} × {item.quantity}
              </span>
              <span className="tabular-nums">{money(item.unitPriceCents * item.quantity)}</span>
            </div>
          ))}
        </div>

        <dl className="mt-5 space-y-1.5 text-sm">
          <div className="flex justify-between text-[#A49E95]">
            <dt>Subtotal</dt>
            <dd className="tabular-nums text-[#F5F2EC]">{money(order.subtotalCents)}</dd>
          </div>
          {order.discountCents > 0 && (
            <div className="flex justify-between text-[#C7A683]">
              <dt>Discount ({order.couponCode})</dt>
              <dd className="tabular-nums">−{money(order.discountCents)}</dd>
            </div>
          )}
          <div className="flex justify-between text-[#A49E95]">
            <dt>Shipping</dt>
            <dd className="tabular-nums text-[#F5F2EC]">
              {order.shippingCents === 0 ? 'Complimentary' : money(order.shippingCents)}
            </dd>
          </div>
          <div className="flex justify-between text-[#A49E95]">
            <dt>Tax</dt>
            <dd className="tabular-nums text-[#F5F2EC]">{money(order.taxCents)}</dd>
          </div>
          <div className="flex justify-between border-t border-[#262421] pt-3 font-medium text-[#F5F2EC]">
            <dt>Total</dt>
            <dd className="tabular-nums">{money(order.totalCents)}</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onTrack}
            className="bg-[#F5F2EC] px-6 py-3 text-xs font-medium tracking-[0.08em] text-[#0C0C0B]"
          >
            Track order
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="border border-[#F5F2EC] px-6 py-3 text-xs font-medium tracking-[0.08em] text-[#F5F2EC]"
          >
            Continue shopping
          </button>
        </div>

        <OrderActionPanel
          order={order}
          onUpdated={(updated, delivery) => onOrderUpdated?.(updated, delivery)}
        />
      </div>

      <OrderReceiptModal order={order} open={receiptOpen} onClose={() => setReceiptOpen(false)} />
    </div>
  );
}

