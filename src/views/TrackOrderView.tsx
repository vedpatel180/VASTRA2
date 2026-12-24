import { useState, type FormEvent } from 'react';
import { OrderActionPanel } from '../components/OrderActionPanel';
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

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await api.trackOrder(orderNumber.trim(), email.trim());
      setOrder(res.order);
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Unable to locate order.');
    }
  };

  const currentIdx = order ? TIMELINE.indexOf(order.orderStatus) : -1;

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8 lg:py-16">
      <p className="text-xs text-[#C7A683]">Client Services</p>
      <h1 className="font-display mt-1 text-4xl font-normal text-[#F5F2EC]">Track your order</h1>
      <p className="mt-2 text-sm text-[#A49E95]">
        Enter your order number (for example <span className="font-mono text-[#F5F2EC]">VTR-1042</span>) and email (
        <span className="font-mono text-[#F5F2EC]">collector@example.com</span>) to view status, cancel before shipping, or start a return.
      </p>

      <form onSubmit={handleLookup} className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <input
          required
          aria-label="Order number"
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="Order number (VTR-1042)"
          className="h-11 border border-[#262421] bg-[#141413] px-3 font-mono text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
        />
        <input
          type="email"
          required
          aria-label="Order email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Order email"
          className="h-11 border border-[#262421] bg-[#141413] px-3 text-sm text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
        />
        <button type="submit" className="h-11 bg-[#F5F2EC] text-xs font-medium tracking-[0.06em] text-[#0C0C0B]">
          Locate order
        </button>
      </form>

      {error && <p role="alert" className="mt-4 text-xs text-[#E07A7A]">{error}</p>}

      {order && (
        <div className="mt-10 border border-[#262421] bg-[#141413] p-6 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#262421] pb-4">
            <div>
              <p className="font-mono text-sm text-[#C7A683]">{order.orderNumber}</p>
              <p className="mt-1 text-xs text-[#A49E95]">
                Status: <strong className="text-[#F5F2EC]">{order.orderStatus.replace(/_/g, ' ')}</strong>
                {order.trackingNumber && (
                  <span>
                    {' '}
                    · Tracking: <span className="font-mono text-[#F5F2EC]">{order.trackingNumber}</span>
                  </span>
                )}
              </p>
            </div>
            <p className="text-sm font-medium tabular-nums text-[#F5F2EC]">{money(order.totalCents)}</p>
          </div>

          {/* Fulfillment timeline */}
          <div className="mt-6 grid grid-cols-4 gap-2">
            {TIMELINE.map((step, idx) => {
              const active = currentIdx >= idx;
              return (
                <div key={step} className="space-y-2">
                  <div className={`h-[2px] w-full ${active ? 'bg-[#C7A683]' : 'bg-[#262421]'}`} />
                  <p className={`text-xs capitalize ${active ? 'font-medium text-[#F5F2EC]' : 'text-[#A49E95]'}`}>
                    {step}
                  </p>
                </div>
              );
            })}
          </div>

          <ul className="mt-8 divide-y divide-[#262421] border-y border-[#262421]">
            {order.items.map((item) => (
              <li key={`${item.productId}-${item.variantId}`} className="flex justify-between py-3 text-sm text-[#F5F2EC]">
                <span>
                  {item.productName} ({item.colorName} / {item.size}) × {item.quantity}
                </span>
                <span className="tabular-nums">{money(item.unitPriceCents * item.quantity)}</span>
              </li>
            ))}
          </ul>

          <OrderActionPanel order={order} onUpdated={(updated) => setOrder(updated)} />
        </div>
      )}
    </div>
  );
}
