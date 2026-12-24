import { RotateCcw, XCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import type { EmailDeliveryInfo, Order } from '../types';

const CANCEL_REASONS = [
  'Ordered by mistake',
  'Changed my mind',
  'Need to change size or color',
  'Update shipping address',
  'Other',
];

const RETURN_REASONS = [
  'Size or fit issue',
  'Item arrived damaged',
  'Color or fabric differed from photos',
  'Changed my mind',
  'Other',
];

interface OrderActionPanelProps {
  order: Order;
  onUpdated: (order: Order, emailDelivery?: EmailDeliveryInfo) => void;
  compact?: boolean;
}

export function OrderActionPanel({ order, onUpdated, compact = false }: OrderActionPanelProps) {
  const [activeType, setActiveType] = useState<'cancellation' | 'return' | null>(null);
  const [selectedReason, setSelectedReason] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const canCancel = !['shipped', 'delivered', 'cancelled', 'returned', 'cancellation_requested', 'return_requested'].includes(
    order.orderStatus,
  );
  const canReturn = !['cancelled', 'returned', 'cancellation_requested', 'return_requested'].includes(
    order.orderStatus,
  );

  const openForm = (type: 'cancellation' | 'return') => {
    setActiveType(type);
    setSelectedReason(type === 'cancellation' ? CANCEL_REASONS[0] : RETURN_REASONS[0]);
    setNote('');
    setFeedback(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeType) return;
    const reasonText = note.trim() ? `${selectedReason} — ${note.trim()}` : selectedReason;
    if (reasonText.length < 5) {
      setFeedback({ kind: 'error', text: 'Please select or enter a valid reason.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.requestOrderAction(order.orderNumber, order.customerEmail, activeType, reasonText);
      onUpdated(res.order, res.emailDelivery);
      setActiveType(null);
      setNote('');
      const emailNote = res.emailDelivery?.sent
        ? ` Confirmation emailed to ${res.emailDelivery.to}.`
        : '';
      setFeedback({
        kind: 'success',
        text: `Your ${activeType} request for ${order.orderNumber} has been submitted.${emailNote}`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const statusClosed = ['cancelled', 'returned', 'cancellation_requested', 'return_requested'].includes(
    order.orderStatus,
  );

  const reasons = activeType === 'cancellation' ? CANCEL_REASONS : RETURN_REASONS;

  return (
    <div className={compact ? 'mt-4 border-t border-[#262421] pt-4' : 'mt-6 border-t border-[#262421] pt-6'}>
      {statusClosed ? (
        <p className="text-xs text-[#C7A683]">
          {order.orderStatus === 'cancellation_requested' &&
            'Cancellation requested — our team is reviewing your request and will email an update.'}
          {order.orderStatus === 'return_requested' &&
            'Return requested — return instructions will be emailed to your registered address.'}
          {order.orderStatus === 'cancelled' && 'This order has been cancelled.'}
          {order.orderStatus === 'returned' && 'This order has been returned and refunded.'}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {canCancel && (
            <button
              type="button"
              onClick={() => openForm('cancellation')}
              className={`inline-flex items-center gap-2 border px-4 py-2 text-xs font-medium tracking-[0.04em] transition-colors ${
                activeType === 'cancellation'
                  ? 'border-[#E07A7A] bg-[#261818] text-[#F2B8B8]'
                  : 'border-[#262421] text-[#F5F2EC] hover:border-[#E07A7A] hover:text-[#F2B8B8]'
              }`}
            >
              <XCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Cancel order</span>
            </button>
          )}

          {canReturn && (
            <button
              type="button"
              onClick={() => openForm('return')}
              className={`inline-flex items-center gap-2 border px-4 py-2 text-xs font-medium tracking-[0.04em] transition-colors ${
                activeType === 'return'
                  ? 'border-[#C7A683] bg-[#1C1B19] text-[#C7A683]'
                  : 'border-[#262421] text-[#F5F2EC] hover:border-[#C7A683] hover:text-[#C7A683]'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Return product</span>
            </button>
          )}
        </div>
      )}

      {activeType && !statusClosed && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 border border-[#262421] bg-[#0C0C0B] p-4">
          <p className="text-xs font-medium tracking-[0.04em] text-[#F5F2EC]">
            {activeType === 'cancellation'
              ? 'Cancel this order'
              : 'Request a product return (30-day unworn policy)'}
          </p>

          <div>
            <label htmlFor={`reason-${order.id}-${activeType}`} className="block text-[11px] text-[#A49E95]">
              Reason
            </label>
            <select
              id={`reason-${order.id}-${activeType}`}
              value={selectedReason}
              onChange={(e) => setSelectedReason(e.target.value)}
              className="mt-1 h-10 w-full border border-[#262421] bg-[#141413] px-3 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
            >
              {reasons.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`note-${order.id}-${activeType}`} className="block text-[11px] text-[#A49E95]">
              Additional details (optional)
            </label>
            <textarea
              id={`note-${order.id}-${activeType}`}
              rows={2}
              maxLength={350}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                activeType === 'cancellation'
                  ? 'Any note for our team...'
                  : 'Condition of item or exchange preference...'
              }
              className="mt-1 w-full border border-[#262421] bg-[#141413] p-2.5 text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="h-9 bg-[#F5F2EC] px-4 text-xs font-medium tracking-[0.04em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:opacity-50"
            >
              {submitting
                ? 'Submitting...'
                : activeType === 'cancellation'
                  ? 'Confirm cancellation'
                  : 'Submit return request'}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveType(null);
                setFeedback(null);
              }}
              className="h-9 px-3 text-xs text-[#A49E95] hover:text-[#F5F2EC]"
            >
              Keep order
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <p
          role="status"
          className={`mt-3 text-xs ${feedback.kind === 'error' ? 'text-[#E07A7A]' : 'text-[#C7A683]'}`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
