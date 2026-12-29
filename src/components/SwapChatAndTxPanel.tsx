import { AlertTriangle, CheckCircle2, Send, Star, Truck } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { SWAP_REQUEST_STATUS_LABELS, SWAP_STAGE_STEPS } from '../lib/fashionSwap';
import type { SwapMessage, SwapRequest, SwapTransaction } from '../types';

interface SwapChatAndTxPanelProps {
  requestId: string;
  currentUserId: string;
  onUpdated: () => void;
}

export function SwapChatAndTxPanel({
  requestId,
  currentUserId,
  onUpdated,
}: SwapChatAndTxPanelProps) {
  const [reqObj, setReqObj] = useState<SwapRequest | null>(null);
  const [messages, setMessages] = useState<SwapMessage[]>([]);
  const [tx, setTx] = useState<SwapTransaction | null>(null);
  const [text, setText] = useState('');
  const [counterCash, setCounterCash] = useState('0');
  const [counterNote, setCounterNote] = useState('');
  const [showCounter, setShowCounter] = useState(false);

  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');
  const [disputeReason, setDisputeReason] = useState('');
  const [showDispute, setShowDispute] = useState(false);

  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewDone, setReviewDone] = useState(false);

  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadThread = useCallback(async () => {
    try {
      const res = await api.getSwapMessages(requestId);
      setReqObj(res.request);
      setMessages(res.messages);
      setTx(res.transaction);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load swap conversation.');
    }
  }, [requestId]);

  useEffect(() => {
    void loadThread();
  }, [loadThread]);

  useEffect(() => {
    let source: EventSource | null = null;
    try {
      source = new EventSource('/api/swaps/stream');
      source.addEventListener('swap_message', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as { requestId?: string };
          if (data.requestId === requestId) void loadThread();
        } catch {
          void loadThread();
        }
      });
      source.addEventListener('swap_request_updated', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as { requestId?: string };
          if (data.requestId === requestId) void loadThread();
        } catch {
          void loadThread();
        }
      });
      source.addEventListener('swap_transaction_updated', () => void loadThread());
    } catch {
      // polling fallback below
    }
    const timer = window.setInterval(() => void loadThread(), 15_000);
    return () => {
      source?.close();
      window.clearInterval(timer);
    };
  }, [requestId, loadThread]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setError('');
    try {
      await api.sendSwapMessage(requestId, text.trim());
      setText('');
      await loadThread();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message failed.');
    }
  };

  const handleAction = async (
    action: 'accept' | 'accept_counter' | 'reject' | 'counter' | 'cancel',
  ) => {
    setError('');
    setFeedback('');
    try {
      const res = await api.respondSwapRequest(requestId, {
        action,
        cashDiffCents: action === 'counter' ? Math.round((Number(counterCash) || 0) * 100) : undefined,
        note: action === 'counter' ? counterNote.trim() : undefined,
      });
      setReqObj(res.request);
      if (res.transaction) setTx(res.transaction);
      setShowCounter(false);
      setCounterNote('');
      setFeedback(`Request updated: ${SWAP_REQUEST_STATUS_LABELS[res.request.status] || res.request.status}.`);
      onUpdated();
      await loadThread();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleTxUpdate = async (
    action: 'submit_shipping' | 'mark_dispatched' | 'confirm_delivery' | 'confirm_receipt' | 'dispute',
  ) => {
    if (!tx) return;
    setError('');
    setFeedback('');
    try {
      const res = await api.updateSwapTransaction(tx.id, {
        action,
        carrier: action === 'submit_shipping' ? carrier.trim() : undefined,
        trackingNumber: action === 'submit_shipping' ? tracking.trim() : undefined,
        reason: action === 'dispute' ? disputeReason.trim() : undefined,
      });
      setTx(res.transaction);
      setCarrier('');
      setTracking('');
      setDisputeReason('');
      setShowDispute(false);
      setFeedback(`Swap stage updated to ${res.transaction.stage.replace(/_/g, ' ')}.`);
      onUpdated();
      await loadThread();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update transaction.');
    }
  };

  const handleReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!tx) return;
    setError('');
    try {
      await api.submitSwapReview(tx.id, { rating, comment: reviewText.trim() });
      setReviewDone(true);
      setReviewText('');
      setFeedback('Verified swap review published.');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit review.');
    }
  };

  if (!reqObj) {
    return (
      <div className="border border-[#262421] bg-[#0C0C0B] p-6 text-xs text-[#A49E95]">
        {error || 'Loading private swap thread...'}
      </div>
    );
  }

  const isTargetOwner = reqObj.targetOwnerId === currentUserId;
  const canAcceptPending = reqObj.status === 'pending' && isTargetOwner;
  const canAcceptCounter = reqObj.status === 'countered' && reqObj.lastActionById !== currentUserId;
  const canRespond = reqObj.status === 'pending' || reqObj.status === 'countered';

  const isUserA = tx?.userAId === currentUserId;
  const myShipping = tx ? (isUserA ? tx.shippingA : tx.shippingB) : null;
  const myDispatched = tx ? (isUserA ? tx.dispatchedA : tx.dispatchedB) : false;
  const myDelivered = tx ? (isUserA ? tx.deliveredA : tx.deliveredB) : false;
  const myConfirmed = tx ? (isUserA ? tx.confirmedReceiptA : tx.confirmedReceiptB) : false;
  const stageIdx = tx ? SWAP_STAGE_STEPS.findIndex((s) => s.key === tx.stage) : -1;

  return (
    <div className="space-y-6 border border-[#262421] bg-[#141413] p-5">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262421] pb-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.12em] text-[#C7A683]">
            Private Swap Thread
          </p>
          <p className="mt-1 text-sm text-[#F5F2EC]">
            <strong>{reqObj.offeredListingTitle}</strong> ↔{' '}
            <strong>{reqObj.targetListingTitle}</strong>
          </p>
        </div>
        <span className="border border-[#C7A683]/60 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#C7A683]">
          {SWAP_REQUEST_STATUS_LABELS[reqObj.status] || reqObj.status}
        </span>
      </div>

      {error && (
        <div className="border border-[#7c3b34] bg-[#241615] px-3 py-2 text-xs text-[#f3b3ac]">
          {error}
        </div>
      )}
      {feedback && (
        <div className="border border-[#C7A683]/60 bg-[#1C1B19] px-3 py-2 text-xs text-[#F5F2EC]">
          {feedback}
        </div>
      )}

      {/* Action Controls */}
      {canRespond && (
        <div className="flex flex-wrap gap-2">
          {canAcceptPending && (
            <button
              type="button"
              onClick={() => handleAction('accept')}
              className="bg-[#C7A683] px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] text-[#0C0C0B]"
            >
              Accept Swap
            </button>
          )}
          {canAcceptCounter && (
            <button
              type="button"
              onClick={() => handleAction('accept_counter')}
              className="bg-[#C7A683] px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] text-[#0C0C0B]"
            >
              Accept Counter Offer
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCounter((v) => !v)}
            className="border border-[#F5F2EC] px-4 py-2 text-xs uppercase tracking-[0.1em] text-[#F5F2EC]"
          >
            Counter Offer
          </button>
          <button
            type="button"
            onClick={() => handleAction(isTargetOwner ? 'reject' : 'cancel')}
            className="border border-[#262421] px-4 py-2 text-xs uppercase tracking-[0.1em] text-[#A49E95] hover:text-[#F5F2EC]"
          >
            {isTargetOwner ? 'Reject' : 'Cancel'}
          </button>
        </div>
      )}

      {showCounter && canRespond && (
        <div className="grid gap-3 border border-[#262421] bg-[#0C0C0B] p-4 sm:grid-cols-3">
          <input
            type="number"
            value={counterCash}
            onChange={(e) => setCounterCash(e.target.value)}
            placeholder="Cash diff ($)"
            className="border border-[#262421] bg-[#141413] px-3 py-2 text-xs text-[#F5F2EC]"
          />
          <input
            value={counterNote}
            onChange={(e) => setCounterNote(e.target.value)}
            placeholder="Optional counter note..."
            className="border border-[#262421] bg-[#141413] px-3 py-2 text-xs text-[#F5F2EC]"
          />
          <button
            type="button"
            onClick={() => handleAction('counter')}
            className="bg-[#F5F2EC] px-4 py-2 text-xs font-medium uppercase text-[#0C0C0B]"
          >
            Send Counter
          </button>
        </div>
      )}

      {/* Multi-Stage Transaction Tracker */}
      {tx && (
        <div className="space-y-4 border border-[#262421] bg-[#0C0C0B] p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-[#C7A683]">
              <Truck className="h-3.5 w-3.5" />
              Swap Fulfillment Progress
            </h4>
            {tx.stage !== 'completed' && tx.stage !== 'disputed' && (
              <button
                type="button"
                onClick={() => setShowDispute((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] uppercase text-[#A49E95] hover:text-[#f3b3ac]"
              >
                <AlertTriangle className="h-3 w-3" />
                Dispute
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {SWAP_STAGE_STEPS.map((step, i) => {
              const active = tx.stage !== 'disputed' && stageIdx >= i;
              return (
                <div
                  key={step.key}
                  className={`border px-2.5 py-2 text-[10px] uppercase tracking-[0.06em] ${
                    active
                      ? 'border-[#C7A683] bg-[#1C1B19] text-[#C7A683]'
                      : 'border-[#262421] text-[#A49E95]'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    {active && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                    <span>{step.label}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-xs text-[#A49E95]">{tx.agreedTerms}</p>

          {tx.stage === 'disputed' && (
            <div className="border border-[#7c3b34] bg-[#241615] p-3 text-xs text-[#f3b3ac]">
              Disputed: {tx.disputeReason || 'Awaiting admin moderation.'}
            </div>
          )}

          {tx.stage !== 'completed' && tx.stage !== 'disputed' && (
            <div className="flex flex-wrap items-end gap-2">
              {!myShipping ? (
                <>
                  <input
                    value={carrier}
                    onChange={(e) => setCarrier(e.target.value)}
                    placeholder="Carrier (e.g., DHL)"
                    className="border border-[#262421] bg-[#141413] px-3 py-2 text-xs text-[#F5F2EC]"
                  />
                  <input
                    value={tracking}
                    onChange={(e) => setTracking(e.target.value)}
                    placeholder="Tracking number"
                    className="border border-[#262421] bg-[#141413] px-3 py-2 text-xs text-[#F5F2EC]"
                  />
                  <button
                    type="button"
                    onClick={() => handleTxUpdate('submit_shipping')}
                    className="bg-[#F5F2EC] px-3.5 py-2 text-xs font-medium uppercase text-[#0C0C0B]"
                  >
                    Submit Shipping
                  </button>
                </>
              ) : !myDispatched ? (
                <button
                  type="button"
                  onClick={() => handleTxUpdate('mark_dispatched')}
                  className="bg-[#F5F2EC] px-3.5 py-2 text-xs font-medium uppercase text-[#0C0C0B]"
                >
                  Mark Item Dispatched
                </button>
              ) : !myDelivered ? (
                <button
                  type="button"
                  onClick={() => handleTxUpdate('confirm_delivery')}
                  className="bg-[#F5F2EC] px-3.5 py-2 text-xs font-medium uppercase text-[#0C0C0B]"
                >
                  Confirm Delivery Arrived
                </button>
              ) : !myConfirmed ? (
                <button
                  type="button"
                  onClick={() => handleTxUpdate('confirm_receipt')}
                  className="bg-[#C7A683] px-3.5 py-2 text-xs font-medium uppercase text-[#0C0C0B]"
                >
                  Confirm Receipt & Complete
                </button>
              ) : (
                <span className="text-xs text-[#C7A683]">
                  Waiting for the other member to confirm receipt.
                </span>
              )}
            </div>
          )}

          {showDispute && (
            <div className="flex flex-col gap-2 border-t border-[#262421] pt-3 sm:flex-row">
              <input
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Explain the issue for admin review..."
                className="flex-1 border border-[#262421] bg-[#141413] px-3 py-2 text-xs text-[#F5F2EC]"
              />
              <button
                type="button"
                onClick={() => handleTxUpdate('dispute')}
                className="border border-[#7c3b34] bg-[#241615] px-4 py-2 text-xs uppercase text-[#f3b3ac]"
              >
                Open Dispute
              </button>
            </div>
          )}

          {/* Post-completion verified review form */}
          {tx.stage === 'completed' && !reviewDone && (
            <form onSubmit={handleReview} className="space-y-3 border-t border-[#262421] pt-4">
              <p className="text-xs uppercase tracking-[0.1em] text-[#C7A683]">
                Leave a Verified Swap Review
              </p>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button key={star} type="button" onClick={() => setRating(star)}>
                    <Star
                      className={`h-5 w-5 ${
                        star <= rating ? 'fill-[#C7A683] text-[#C7A683]' : 'text-[#A49E95]'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  required
                  minLength={6}
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="How was the item condition and communication?"
                  className="flex-1 border border-[#262421] bg-[#141413] px-3 py-2 text-xs text-[#F5F2EC]"
                />
                <button
                  type="submit"
                  className="bg-[#C7A683] px-4 py-2 text-xs font-medium uppercase text-[#0C0C0B]"
                >
                  Submit Review
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Messages Feed */}
      <div className="max-h-72 space-y-2.5 overflow-y-auto border border-[#262421] bg-[#0C0C0B] p-4">
        {messages.map((m) => {
          const mine = m.senderId === currentUserId;
          const isSystem = m.kind === 'status_update';
          if (isSystem) {
            return (
              <div key={m.id} className="py-1 text-center text-[11px] text-[#A49E95]">
                {m.body}
              </div>
            );
          }
          return (
            <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
              <span className="mb-1 text-[10px] text-[#A49E95]">
                {m.senderName} · {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
              <div
                className={`max-w-[85%] border px-3 py-2 text-xs ${
                  m.kind === 'counter_offer'
                    ? 'border-[#C7A683]/60 bg-[#1C1B19] text-[#C7A683]'
                    : mine
                      ? 'border-[#F5F2EC]/30 bg-[#1C1B19] text-[#F5F2EC]'
                      : 'border-[#262421] bg-[#141413] text-[#F5F2EC]'
                }`}
              >
                {m.kind === 'counter_offer' && (
                  <p className="mb-0.5 font-mono text-[10px] uppercase">Counter Offer</p>
                )}
                {m.body}
              </div>
            </div>
          );
        })}
      </div>

      {/* Send message */}
      <form onSubmit={handleSend} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Send a private message..."
          className="flex-1 border border-[#262421] bg-[#0C0C0B] px-3 py-2.5 text-sm text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 bg-[#F5F2EC] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.1em] text-[#0C0C0B] hover:bg-[#C7A683]"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>
    </div>
  );
}
