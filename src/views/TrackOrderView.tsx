import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { formatMoney } from '../lib/commerce';
import type { Order } from '../types';

const TIMELINE = ['confirmed', 'preparing', 'shipped', 'delivered'];

export function TrackOrderView() {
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
      <p className="text-xs text-[#5C5954]">Client Services</p>
      <h1 className="font-display mt-1 text-4xl font-normal text-[#191817]">Track your order</h1>
      <p className="mt-2 text-sm text-[#5C5954]">
        Enter your order number (for example <span className="font-mono text-[#191817]">VTR-1042</span>) and email (<span className="font-mono text-[#191817]">collector@example.com</span>) to view fulfillment status.
      </p>

      <form onSubmit={handleLookup} className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <input
          required
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="Order number (VTR-1042)"
          className="h-11 border border-[#DEDAD1] bg-[#F8F7F4] px-3 font-mono text-xs"
        />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Order email"
          className="h-11 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
        />
        <button type="submit" className="h-11 bg-[#191817] text-xs font-medium tracking-[0.06em] text-[#F8F7F4]">
          Locate order
        </button>
      </form>

      {error && <p role="alert" className="mt-4 text-xs text-[#8B2E2E]">{error}</p>}

      {order && (
        <div className="mt-10 border border-[#DEDAD1] bg-[#F0EEE9] p-6 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#DEDAD1] pb-4">
            <div>
              <p className="font-mono text-sm text-[#191817]">{order.orderNumber}</p>
              <p className="mt-1 text-xs text-[#5C5954]">
                Status: <strong className="text-[#191817]">{order.orderStatus.replace(/_/g, ' ')}</strong>
                {order.trackingNumber && <span> · Tracking: <span className="font-mono">{order.trackingNumber}</span></span>}
              </p>
            </div>
            <p className="text-sm font-medium tabular-nums text-[#191817]">{formatMoney(order.totalCents)}</p>
          </div>

          {/* Fulfillment timeline */}
          <div className="mt-6 grid grid-cols-4 gap-2">
            {TIMELINE.map((step, idx) => {
              const active = currentIdx >= idx;
              return (
                <div key={step} className="space-y-2">
                  <div className={`h-[2px] w-full ${active ? 'bg-[#4A5240]' : 'bg-[#DEDAD1]'}`} />
                  <p className={`text-xs capitalize ${active ? 'font-medium text-[#191817]' : 'text-[#5C5954]'}`}>
                    {step}
                  </p>
                </div>
              );
            })}
          </div>

          <ul className="mt-8 divide-y divide-[#DEDAD1] border-y border-[#DEDAD1]">
            {order.items.map((item) => (
              <li key={`${item.productId}-${item.variantId}`} className="flex justify-between py-3 text-sm">
                <span>
                  {item.productName} ({item.colorName} / {item.size}) × {item.quantity}
                </span>
                <span className="tabular-nums">{formatMoney(item.unitPriceCents * item.quantity)}</span>
              </li>
            ))}
          </ul>

          {!['cancelled', 'returned', 'cancellation_requested', 'return_requested'].includes(order.orderStatus) && (
            <form onSubmit={handleRequest} className="mt-8 space-y-3">
              <h2 className="text-xs font-semibold tracking-[0.04em] text-[#191817]">
                Request {requestType}
              </h2>
              <textarea
                required
                minLength={5}
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly describe your reason..."
                className="w-full border border-[#DEDAD1] bg-[#F8F7F4] p-3 text-xs"
              />
              <button
                type="submit"
                className="border border-[#191817] px-5 py-2.5 text-xs font-medium text-[#191817] hover:bg-[#191817] hover:text-[#F8F7F4]"
              >
                Submit {requestType} request
              </button>
            </form>
          )}
          {actionMessage && <p className="mt-4 text-xs text-[#4A5240]">{actionMessage}</p>}
        </div>
      )}
    </div>
  );
}
