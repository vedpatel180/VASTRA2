import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useLocale } from '../lib/locale-context';
import type { Order } from '../types';

const TIMELINE = ['confirmed', 'preparing', 'shipped', 'delivered'];

export function TrackOrderView() {
  const { money } = useLocale();
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [requestType, setRequestType] = useState<'cancellation' | 'return'>('cancellation');
  const [reason, setReason] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setActionMessage('');
    try {
      const res = await api.trackOrder(orderNumber.trim(), email.trim());
      setOrder(res.order);
      setRequestType(
        ['shipped', 'delivered'].includes(res.order.orderStatus) ? 'return' : 'cancellation',
      );
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Unable to locate order.');
    }
  };

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setActionMessage('');
    try {
      const res = await api.requestOrderAction(order.orderNumber, order.customerEmail, requestType, reason);
      setOrder(res.order);
      setReason('');
      setActionMessage(`Your ${requestType} request has been submitted for review.`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Unable to submit request.');
    }
  };

  const currentIdx = order ? TIMELINE.indexOf(order.orderStatus) : -1;

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8 lg:py-16">
      <p className="text-xs text-[#C7B08B]">Client Services</p>
      <h1 className="font-display mt-1 text-4xl font-normal text-[#F2EFE9]">Track your order</h1>
      <p className="mt-2 text-sm text-[#A6A096]">
        Enter your order number (for example <span className="font-mono text-[#F2EFE9]">VTR-1042</span>) and email (
        <span className="font-mono text-[#F2EFE9]">collector@example.com</span>) to view fulfillment status.
      </p>

      <form onSubmit={handleLookup} className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <input
          required
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="Order number (VTR-1042)"
          className="h-11 border border-[#2B2925] bg-[#161513] px-3 font-mono text-xs text-[#F2EFE9] placeholder:text-[#8C857A] focus:border-[#C7B08B] focus:outline-none"
        />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Order email"
          className="h-11 border border-[#2B2925] bg-[#161513] px-3 text-sm text-[#F2EFE9] placeholder:text-[#8C857A] focus:border-[#C7B08B] focus:outline-none"
        />
        <button type="submit" className="h-11 bg-[#F2EFE9] text-xs font-medium tracking-[0.06em] text-[#0E0D0C]">
          Locate order
        </button>
      </form>

      {error && <p role="alert" className="mt-4 text-xs text-[#E07A7A]">{error}</p>}

      {order && (
        <div className="mt-10 border border-[#2B2925] bg-[#161513] p-6 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#2B2925] pb-4">
            <div>
              <p className="font-mono text-sm text-[#C7B08B]">{order.orderNumber}</p>
              <p className="mt-1 text-xs text-[#A6A096]">
                Status: <strong className="text-[#F2EFE9]">{order.orderStatus.replace(/_/g, ' ')}</strong>
                {order.trackingNumber && (
                  <span>
                    {' '}
                    · Tracking: <span className="font-mono text-[#F2EFE9]">{order.trackingNumber}</span>
                  </span>
                )}
              </p>
            </div>
            <p className="text-sm font-medium tabular-nums text-[#F2EFE9]">{money(order.totalCents)}</p>
          </div>

          {/* Fulfillment timeline */}
          <div className="mt-6 grid grid-cols-4 gap-2">
            {TIMELINE.map((step, idx) => {
              const active = currentIdx >= idx;
              return (
                <div key={step} className="space-y-2">
                  <div className={`h-[2px] w-full ${active ? 'bg-[#C7B08B]' : 'bg-[#2B2925]'}`} />
                  <p className={`text-xs capitalize ${active ? 'font-medium text-[#F2EFE9]' : 'text-[#A6A096]'}`}>
                    {step}
                  </p>
                </div>
              );
            })}
          </div>

          <ul className="mt-8 divide-y divide-[#2B2925] border-y border-[#2B2925]">
            {order.items.map((item) => (
              <li key={`${item.productId}-${item.variantId}`} className="flex justify-between py-3 text-sm text-[#F2EFE9]">
                <span>
                  {item.productName} ({item.colorName} / {item.size}) × {item.quantity}
                </span>
                <span className="tabular-nums">{money(item.unitPriceCents * item.quantity)}</span>
              </li>
            ))}
          </ul>

          {!['cancelled', 'returned', 'cancellation_requested', 'return_requested'].includes(order.orderStatus) && (
            <form onSubmit={handleRequest} className="mt-8 space-y-3">
              <h2 className="text-xs font-semibold tracking-[0.04em] text-[#F2EFE9]">
                Request {requestType}
              </h2>
              <textarea
                required
                minLength={5}
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly describe your reason..."
                className="w-full border border-[#2B2925] bg-[#0E0D0C] p-3 text-xs text-[#F2EFE9] placeholder:text-[#8C857A]"
              />
              <button
                type="submit"
                className="border border-[#F2EFE9] px-5 py-2.5 text-xs font-medium text-[#F2EFE9] transition-colors hover:bg-[#F2EFE9] hover:text-[#0E0D0C]"
              >
                Submit {requestType} request
              </button>
            </form>
          )}
          {actionMessage && <p className="mt-4 text-xs text-[#C7B08B]">{actionMessage}</p>}
        </div>
      )}
    </div>
  );
}

