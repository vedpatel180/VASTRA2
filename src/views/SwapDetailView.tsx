import { ArrowLeft, Flag, Repeat, ShieldCheck, Star } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import { useLocale } from '../lib/locale-context';
import type { SwapListing, SwapOwnerSummary, SwapReview } from '../types';

interface SwapDetailViewProps {
  listingId: string;
  isSignedIn: boolean;
  onBack: () => void;
  onRequireSignIn: () => void;
  onSwapRequestSent: () => void;
}

export function SwapDetailView({
  listingId,
  isSignedIn,
  onBack,
  onRequireSignIn,
  onSwapRequestSent,
}: SwapDetailViewProps) {
  const { money } = useLocale();
  const [listing, setListing] = useState<SwapListing | null>(null);
  const [ownerSummary, setOwnerSummary] = useState<SwapOwnerSummary | null>(null);
  const [reviews, setReviews] = useState<SwapReview[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [myAvailable, setMyAvailable] = useState<SwapListing[]>([]);
  const [activeImage, setActiveImage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Swap request modal
  const [showRequest, setShowRequest] = useState(false);
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [cashDiff, setCashDiff] = useState('0');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Report modal
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportMsg, setReportMsg] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getSwapListingDetail(listingId);
      setListing(res.listing);
      setOwnerSummary(res.ownerSummary);
      setReviews(res.reviews);
      setIsOwner(res.isOwner);
      setMyAvailable(res.myAvailableListings);
      setSelectedOfferId(res.myAvailableListings[0]?.id || '');
      setActiveImage(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load swap listing.');
    } finally {
      setLoading(false);
    }
  }, [listingId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleSendRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOfferId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.createSwapRequest({
        targetListingId: listingId,
        offeredListingId: selectedOfferId,
        cashDiffCents: Math.round((Number(cashDiff) || 0) * 100),
        note: note.trim(),
      });
      setFeedback({
        kind: 'ok',
        text: 'Swap request sent! Open Account → Fashion Swap to chat privately and track responses.',
      });
      setShowRequest(false);
      setNote('');
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to send swap request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (!listing) return;
    try {
      await api.submitCommunityReport({
        module: 'swap',
        targetType: 'swap_listing',
        targetId: listing.id,
        targetLabel: listing.title,
        reason: reportReason.trim(),
      });
      setReportMsg('Report sent to VASTRA moderation.');
      setReportReason('');
      setTimeout(() => {
        setShowReport(false);
        setReportMsg('');
      }, 1500);
    } catch (err) {
      setReportMsg(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-20 text-center text-sm text-[#A49E95]">
        Loading swap details...
      </div>
    );
  }
  if (error || !listing || !ownerSummary) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-20 text-center">
        <p className="text-sm text-[#f3b3ac]">{error || 'Listing not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 border border-[#F5F2EC] px-5 py-2 text-xs uppercase tracking-[0.12em] text-[#F5F2EC]"
        >
          Back to Fashion Swap
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#262421] pb-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-[#A49E95] hover:text-[#F5F2EC]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Swap Zone
        </button>
        <button
          type="button"
          onClick={() => setShowReport(true)}
          className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.1em] text-[#A49E95] hover:text-[#F5F2EC]"
        >
          <Flag className="h-3.5 w-3.5" />
          Report Listing
        </button>
      </div>

      {feedback && (
        <div
          className={`mt-6 flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${
            feedback.kind === 'ok'
              ? 'border-[#C7A683]/60 bg-[#1C1B19] text-[#F5F2EC]'
              : 'border-[#7c3b34] bg-[#241615] text-[#f3b3ac]'
          }`}
        >
          <span>{feedback.text}</span>
          {feedback.kind === 'ok' && (
            <button
              type="button"
              onClick={onSwapRequestSent}
              className="text-xs uppercase tracking-[0.12em] text-[#C7A683] underline"
            >
              Open Swap Chats
            </button>
          )}
        </div>
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        {/* Image Gallery */}
        <div>
          <div className="aspect-[3/4] overflow-hidden border border-[#262421] bg-[#0C0C0B]">
            <ProductImage
              src={listing.images[activeImage] || listing.images[0] || ''}
              alt={listing.title}
              objectPosition={listing.objectPosition || '50% 18%'}
              priority
            />
          </div>
          {listing.images.length > 1 && (
            <div className="mt-3 grid grid-cols-5 gap-2">
              {listing.images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActiveImage(idx)}
                  className={`aspect-[3/4] overflow-hidden border ${
                    activeImage === idx ? 'border-[#C7A683]' : 'border-[#262421]'
                  }`}
                >
                  <ProductImage src={img} alt={`${listing.title} ${idx + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Item Info & Owner Profile */}
        <div className="flex flex-col">
          <div className="flex flex-wrap items-center gap-3 text-[11px] uppercase tracking-[0.12em]">
            <span className="border border-[#C7A683]/60 px-2.5 py-0.5 text-[#C7A683]">
              {listing.status}
            </span>
            <span className="text-[#A49E95]">{listing.category}</span>
            <span className="text-[#A49E95]">· {listing.condition}</span>
          </div>
          <h1 className="mt-3 font-display text-3xl text-[#F5F2EC] sm:text-4xl">{listing.title}</h1>
          <p className="mt-1.5 text-sm text-[#C7A683]">{listing.brand}</p>

          <div className="mt-6 grid grid-cols-3 border border-[#262421] bg-[#141413]">
            <div className="border-r border-[#262421] p-4">
              <p className="text-[10px] uppercase tracking-[0.1em] text-[#A49E95]">Size</p>
              <p className="mt-1 font-mono text-base text-[#F5F2EC]">{listing.size}</p>
            </div>
            <div className="border-r border-[#262421] p-4">
              <p className="text-[10px] uppercase tracking-[0.1em] text-[#A49E95]">Est. Value</p>
              <p className="mt-1 font-mono text-base text-[#F5F2EC]">
                {listing.estimatedValueCents ? money(listing.estimatedValueCents) : 'Open'}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10px] uppercase tracking-[0.1em] text-[#A49E95]">Original</p>
              <p className="mt-1 font-mono text-base text-[#A49E95]">
                {listing.originalPriceCents ? money(listing.originalPriceCents) : '—'}
              </p>
            </div>
          </div>

          <p className="mt-6 text-sm leading-relaxed text-[#A49E95]">{listing.description}</p>

          <div className="mt-6 border border-[#262421] bg-[#141413] p-5">
            <h2 className="text-[11px] uppercase tracking-[0.12em] text-[#C7A683]">
              Preferred Exchange
            </h2>
            <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[#A49E95]">Categories</p>
                <p className="mt-1 text-[#F5F2EC]">
                  {listing.preferredCategories.length
                    ? listing.preferredCategories.join(', ')
                    : 'Open to all categories'}
                </p>
              </div>
              <div>
                <p className="text-[#A49E95]">Sizes</p>
                <p className="mt-1 text-[#F5F2EC]">
                  {listing.preferredSizes.length
                    ? listing.preferredSizes.join(', ')
                    : 'Open to any size'}
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs text-[#A49E95]">
              Cash difference:{' '}
              <span className="text-[#F5F2EC]">
                {listing.cashPreference === 'even_swap'
                  ? 'Even swap preferred'
                  : listing.cashPreference === 'open_to_cash'
                    ? 'Open to cash adjustment'
                    : 'Cash difference required'}
              </span>
            </p>
          </div>

          {/* Primary Action */}
          <div className="mt-6">
            {isOwner ? (
              <div className="border border-[#262421] bg-[#141413] px-4 py-3 text-center text-xs uppercase tracking-[0.1em] text-[#A49E95]">
                This is your listing
              </div>
            ) : listing.status !== 'available' ? (
              <div className="border border-[#262421] bg-[#141413] px-4 py-3 text-center text-xs uppercase tracking-[0.1em] text-[#A49E95]">
                Item currently {listing.status}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!isSignedIn) {
                    onRequireSignIn();
                    return;
                  }
                  setShowRequest(true);
                }}
                className="inline-flex w-full items-center justify-center gap-2 bg-[#F5F2EC] px-6 py-3.5 text-xs font-medium uppercase tracking-[0.14em] text-[#0C0C0B] transition-colors hover:bg-[#C7A683]"
              >
                <Repeat className="h-4 w-4" />
                Send Swap Request
              </button>
            )}
          </div>

          {/* Public Owner Summary (no private email/phone) */}
          <div className="mt-8 border border-[#262421] bg-[#141413] p-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center border border-[#262421] bg-[#0C0C0B] font-mono text-xs text-[#F5F2EC]">
                  {ownerSummary.avatarInitials}
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-medium text-[#F5F2EC]">{ownerSummary.username}</p>
                    {ownerSummary.verified && (
                      <span className="inline-flex items-center gap-1 border border-[#C7A683]/40 px-1.5 py-0.5 text-[10px] uppercase tracking-[0.06em] text-[#C7A683]">
                        <ShieldCheck className="h-3 w-3" /> Verified
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#A49E95]">
                    {ownerSummary.completedSwaps} completed swap(s) ·{' '}
                    {ownerSummary.reliabilityPercent}% reliability
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="inline-flex items-center gap-1 font-mono text-base text-[#C7A683]">
                  <Star className="h-4 w-4 fill-[#C7A683]" />
                  {ownerSummary.averageRating > 0 ? ownerSummary.averageRating.toFixed(1) : 'New'}
                </p>
                <p className="text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                  {ownerSummary.reviewCount} review(s)
                </p>
              </div>
            </div>

            {reviews.length > 0 && (
              <div className="mt-4 space-y-3 border-t border-[#262421] pt-4">
                {reviews.slice(0, 3).map((rev) => (
                  <div key={rev.id} className="text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#F5F2EC]">{rev.reviewerName}</span>
                      <span className="font-mono text-[#C7A683]">{'★'.repeat(rev.rating)}</span>
                    </div>
                    <p className="mt-1 text-[#A49E95]">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Send Swap Request Modal */}
      {showRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSendRequest}
            className="w-full max-w-lg border border-[#262421] bg-[#141413] p-6"
          >
            <h3 className="font-display text-2xl text-[#F5F2EC]">Propose a Swap</h3>
            <p className="mt-1 text-xs text-[#A49E95]">
              Offer one of your available pieces for <strong className="text-[#F5F2EC]">{listing.title}</strong>.
            </p>

            {myAvailable.length === 0 ? (
              <div className="mt-5 border border-[#262421] bg-[#0C0C0B] p-4 text-xs text-[#A49E95]">
                You do not have any available swap listings yet. Head back to Fashion Swap and click
                “List Item for Swap” to add a garment first.
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Your Item to Offer *
                  </label>
                  <select
                    required
                    value={selectedOfferId}
                    onChange={(e) => setSelectedOfferId(e.target.value)}
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2.5 text-sm text-[#F5F2EC]"
                  >
                    {myAvailable.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.brand} · {m.size})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Optional Cash Difference ($)
                  </label>
                  <input
                    type="number"
                    value={cashDiff}
                    onChange={(e) => setCashDiff(e.target.value)}
                    placeholder="0"
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                  />
                  <p className="mt-1 text-[11px] text-[#A49E95]">
                    Positive = you add cash. Negative = owner adds cash. Zero = even swap.
                  </p>
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Message to Owner
                  </label>
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Share condition details or preferred shipping window..."
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
                  />
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2 border-t border-[#262421] pt-4">
              <button
                type="button"
                onClick={() => setShowRequest(false)}
                className="border border-[#262421] px-4 py-2 text-xs uppercase text-[#A49E95]"
              >
                Cancel
              </button>
              {myAvailable.length > 0 && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-[#C7A683] px-5 py-2 text-xs font-medium uppercase tracking-[0.12em] text-[#0C0C0B] disabled:opacity-50"
                >
                  {submitting ? 'Sending...' : 'Send Swap Request'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {showReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleReport}
            className="w-full max-w-md border border-[#262421] bg-[#141413] p-6"
          >
            <h3 className="font-display text-xl text-[#F5F2EC]">Report Swap Listing</h3>
            <textarea
              required
              minLength={6}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe counterfeit risk, misleading condition, or policy issue..."
              className="mt-4 w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F5F2EC]"
            />
            {reportMsg && <p className="mt-2 text-xs text-[#C7A683]">{reportMsg}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReport(false)}
                className="border border-[#262421] px-4 py-2 text-xs uppercase text-[#A49E95]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-[#C7A683] px-4 py-2 text-xs font-medium uppercase text-[#0C0C0B]"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
