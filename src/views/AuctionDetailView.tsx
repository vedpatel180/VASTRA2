import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Flag,
  Gavel,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AuctionCountdown } from '../components/AuctionCountdown';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import { getAuctionStatusLabel, getMinimumNextBidCents } from '../lib/auctions';
import { useLocale } from '../lib/locale-context';
import type { AuctionBidRecord, PublicAuctionListing, UserProfile } from '../types';

interface AuctionDetailViewProps {
  auctionId: string;
  user: UserProfile | null;
  onBack: () => void;
  onRequireSignIn: () => void;
  onNotify?: (msg: string) => void;
}

export function AuctionDetailView({
  auctionId,
  user,
  onBack,
  onRequireSignIn,
  onNotify,
}: AuctionDetailViewProps) {
  const { money } = useLocale();
  const [auction, setAuction] = useState<PublicAuctionListing | null>(null);
  const [bids, setBids] = useState<AuctionBidRecord[]>([]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [bidDollars, setBidDollars] = useState('');
  const [placingBid, setPlacingBid] = useState(false);
  const [bidError, setBidError] = useState('');
  const [bidSuccess, setBidSuccess] = useState('');

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportFeedback, setReportFeedback] = useState('');

  const loadAuction = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const data = await api.getAuction(auctionId);
      setAuction(data.auction);
      setBids(data.bids);
      const minCents = getMinimumNextBidCents(data.auction);
      setBidDollars((prev) => {
        if (!prev) return String(Math.ceil(minCents / 100));
        const currentNum = Math.round(Number(prev) * 100);
        return currentNum < minCents ? String(Math.ceil(minCents / 100)) : prev;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load auction listing.');
    } finally {
      setLoading(false);
    }
  }, [auctionId]);

  useEffect(() => {
    setActiveImageIdx(0);
    setBidDollars('');
    setBidError('');
    setBidSuccess('');
    setReportOpen(false);
    setReportFeedback('');
    void loadAuction(true);
  }, [loadAuction]);

  // Real-time SSE updates + 10s fallback polling for serverless deployments
  useEffect(() => {
    let source: EventSource | null = null;
    try {
      source = new EventSource('/api/auctions/stream');
      const onBidPlaced = (e: MessageEvent) => {
        try {
          const payload = JSON.parse(e.data) as { auctionId: string };
          if (payload.auctionId === auctionId) {
            void loadAuction(false);
          }
        } catch {
          // ignore malformed payload
        }
      };
      const onAuctionChanged = (e: MessageEvent) => {
        try {
          const payload = JSON.parse(e.data) as { id?: string; auctionId?: string };
          if (payload.id === auctionId || payload.auctionId === auctionId) {
            void loadAuction(false);
          }
        } catch {
          // ignore
        }
      };
      source.addEventListener('bid_placed', onBidPlaced);
      source.addEventListener('auction_closed', onAuctionChanged);
      source.addEventListener('auction_updated', onAuctionChanged);
    } catch {
      // SSE unavailable
    }
    const poll = window.setInterval(() => {
      void loadAuction(false);
    }, 10_000);
    return () => {
      source?.close();
      window.clearInterval(poll);
    };
  }, [auctionId, loadAuction]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-20 text-center text-xs tracking-[0.08em] text-[#A49E95]">
        Loading auction lot...
      </div>
    );
  }

  if (error || !auction) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="font-display text-3xl text-[#F5F2EC]">Lot unavailable</p>
        <p className="mt-2 text-xs text-[#A49E95]">{error || 'Auction listing could not be found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-6 bg-[#F5F2EC] px-6 py-3 text-xs font-medium uppercase tracking-[0.08em] text-[#0C0C0B]"
        >
          Back to Auctions
        </button>
      </div>
    );
  }

  const minNextCents = getMinimumNextBidCents(auction);
  const incCents = Math.max(100, auction.minIncrementCents);
  const isLive = auction.status === 'live';
  const isEnded = ['ended', 'sold', 'unsold'].includes(auction.status);
  const isScheduled = auction.status === 'scheduled';
  const isSeller = Boolean(auction.isSeller || (user && user.id === auction.sellerId));
  const images = auction.images.length > 0 ? auction.images : ['/images/product_cashmere_overcoat_1798097181092.jpg'];

  const handlePlaceBid = async (e: FormEvent) => {
    e.preventDefault();
    setBidError('');
    setBidSuccess('');

    if (!user) {
      onRequireSignIn();
      return;
    }

    const amountCents = Math.round(Number(bidDollars) * 100);
    if (!Number.isFinite(amountCents) || amountCents < minNextCents) {
      setBidError(`Your bid must be at least ${money(minNextCents)} (minimum next bid).`);
      return;
    }

    setPlacingBid(true);
    try {
      const res = await api.placeBid(auction.id, amountCents);
      setAuction(res.auction);
      setBids(res.bids);
      const nextMin = getMinimumNextBidCents(res.auction);
      setBidDollars(String(Math.ceil(nextMin / 100)));
      const msg = `Bid placed at ${money(amountCents)}. You are currently the highest bidder.`;
      setBidSuccess(msg);
      onNotify?.(msg);
    } catch (err) {
      setBidError(err instanceof Error ? err.message : 'Unable to place bid.');
    } finally {
      setPlacingBid(false);
    }
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setReportFeedback('');
    if (!user) {
      onRequireSignIn();
      return;
    }
    setReportSubmitting(true);
    try {
      await api.reportAuction(auction.id, reportReason.trim());
      setReportReason('');
      setReportFeedback('Thank you. Our curation team will review this report.');
      setReportOpen(false);
    } catch (err) {
      setReportFeedback(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setReportSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 lg:px-14 lg:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs text-[#A49E95] transition-colors hover:text-[#F5F2EC]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to all auctions</span>
      </button>

      <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left column: multi-image gallery */}
        <div className="lg:col-span-6">
          <div className="relative aspect-[3/4] w-full overflow-hidden border border-[#262421] bg-[#141413]">
            <ProductImage
              src={images[activeImageIdx] || images[0]}
              alt={auction.title}
              objectPosition={auction.objectPosition}
            />
            <div className="absolute left-4 top-4 flex flex-wrap gap-2">
              <span
                className={`border px-3 py-1 text-[10px] font-medium uppercase tracking-[0.08em] backdrop-blur-sm ${
                  isLive
                    ? 'border-[#C7A683] bg-[#0C0C0B]/85 text-[#C7A683]'
                    : 'border-[#262421] bg-[#0C0C0B]/85 text-[#F5F2EC]'
                }`}
              >
                {getAuctionStatusLabel(auction.status)}
              </span>
              {auction.userBidStatus === 'winning' && (
                <span className="border border-[#C7A683] bg-[#C7A683] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#0C0C0B]">
                  You are winning
                </span>
              )}
              {auction.userBidStatus === 'outbid' && (
                <span className="border border-[#E07A7A] bg-[#0C0C0B]/90 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#E07A7A]">
                  Outbid
                </span>
              )}
            </div>
          </div>

          {images.length > 1 && (
            <div className="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-5">
              {images.map((src, idx) => (
                <button
                  key={`${src}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`aspect-[3/4] overflow-hidden border transition-colors ${
                    idx === activeImageIdx
                      ? 'border-[#C7A683]'
                      : 'border-[#262421] opacity-70 hover:opacity-100'
                  }`}
                >
                  <ProductImage src={src} alt={`${auction.title} view ${idx + 1}`} objectPosition={auction.objectPosition} />
                </button>
              ))}
            </div>
          )}

          {/* Description & specs */}
          <div className="mt-8 border border-[#262421] bg-[#141413] p-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#F5F2EC]">
              Description &amp; Specifications
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#A49E95]">{auction.description}</p>

            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-[#262421] pt-5 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-[#A49E95]">Brand</dt>
                <dd className="mt-1 font-medium text-[#F5F2EC]">{auction.brand}</dd>
              </div>
              <div>
                <dt className="text-[#A49E95]">Category</dt>
                <dd className="mt-1 font-medium text-[#F5F2EC]">{auction.category}</dd>
              </div>
              <div>
                <dt className="text-[#A49E95]">Size</dt>
                <dd className="mt-1 font-medium text-[#F5F2EC]">{auction.size}</dd>
              </div>
              <div>
                <dt className="text-[#A49E95]">Condition</dt>
                <dd className="mt-1 font-medium text-[#F5F2EC]">{auction.condition}</dd>
              </div>
              {auction.fabric && (
                <div>
                  <dt className="text-[#A49E95]">Material</dt>
                  <dd className="mt-1 font-medium text-[#F5F2EC]">{auction.fabric}</dd>
                </div>
              )}
              {auction.color && (
                <div>
                  <dt className="text-[#A49E95]">Color</dt>
                  <dd className="mt-1 font-medium text-[#F5F2EC]">{auction.color}</dd>
                </div>
              )}
              {auction.origin && (
                <div>
                  <dt className="text-[#A49E95]">Origin</dt>
                  <dd className="mt-1 font-medium text-[#F5F2EC]">{auction.origin}</dd>
                </div>
              )}
              <div>
                <dt className="text-[#A49E95]">Seller</dt>
                <dd className="mt-1 font-medium text-[#F5F2EC]">{auction.sellerName}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Right column: live timer, bidding box, bid history */}
        <div className="space-y-6 lg:col-span-6">
          <div className="border border-[#262421] bg-[#141413] p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#C7A683]">
              <span className="uppercase tracking-[0.12em]">{auction.brand}</span>
              <span className="text-[#A49E95]">{auction.category}</span>
            </div>

            <h1 className="font-display mt-2 text-3xl font-normal text-[#F5F2EC] sm:text-4xl">
              {auction.title}
            </h1>

            {/* Countdown */}
            <div className="mt-6">
              <p className="mb-2 text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                {isScheduled
                  ? `Auction starts ${new Date(auction.startTime).toLocaleString()}`
                  : isEnded
                    ? 'Auction Ended'
                    : 'Time remaining'}
              </p>
              {isEnded ? (
                <div className="border border-[#262421] bg-[#0C0C0B] p-4 text-center">
                  <p className="font-mono text-sm uppercase tracking-[0.1em] text-[#A49E95]">
                    Auction Ended
                  </p>
                  {auction.status === 'sold' && auction.winnerLabel && (
                    <p className="mt-1.5 text-xs text-[#C7A683]">
                      Won by {auction.winnerLabel} at {money(auction.winningBidCents ?? auction.currentBidCents)}
                    </p>
                  )}
                  {auction.status === 'unsold' && (
                    <p className="mt-1.5 text-xs text-[#A49E95]">
                      Closed without meeting the reserve price.
                    </p>
                  )}
                </div>
              ) : (
                <AuctionCountdown
                  endTime={isScheduled ? auction.startTime : auction.endTime}
                  variant="blocks"
                  endedLabel={isScheduled ? 'Opening now' : 'Auction Ended'}
                  onEnded={() => void loadAuction(false)}
                />
              )}
            </div>

            {/* Pricing summary grid */}
            <div className="mt-6 grid grid-cols-2 gap-4 border-y border-[#262421] py-5 sm:grid-cols-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                  Original retail
                </p>
                <p className="mt-1 font-mono text-sm tabular-nums text-[#A49E95] line-through">
                  {money(auction.retailPriceCents)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                  Starting price
                </p>
                <p className="mt-1 font-mono text-sm tabular-nums text-[#F5F2EC]">
                  {money(auction.startingBidCents)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                  Min increment
                </p>
                <p className="mt-1 font-mono text-sm tabular-nums text-[#F5F2EC]">
                  {money(auction.minIncrementCents)}
                </p>
              </div>
            </div>

            {/* Current highest bid */}
            <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                  {auction.bidCount > 0 ? 'Current highest bid' : 'Starting bid'}
                </p>
                <p className="font-display mt-1 text-4xl font-normal tabular-nums text-[#F5F2EC]">
                  {money(auction.bidCount > 0 ? auction.currentBidCents : auction.startingBidCents)}
                </p>
              </div>
              <div className="text-right text-xs">
                <p className="inline-flex items-center gap-1.5 text-[#F5F2EC]">
                  <Users className="h-3.5 w-3.5 text-[#C7A683]" />
                  <span className="tabular-nums">
                    {auction.bidCount} bid{auction.bidCount === 1 ? '' : 's'} · {auction.bidderCount} bidder{auction.bidderCount === 1 ? '' : 's'}
                  </span>
                </p>
                <p className="mt-1 text-[#A49E95]">
                  {auction.highestBidderLabel
                    ? `Leader: ${auction.highestBidderLabel}${auction.isHighestBidder ? ' (You)' : ''}`
                    : 'No bids placed yet'}
                </p>
                {auction.hasReserve && (
                  <p className={`mt-0.5 text-[11px] ${auction.reserveMet ? 'text-[#C7A683]' : 'text-[#A49E95]'}`}>
                    {auction.reserveMet ? 'Reserve price met' : 'Reserve price not yet met'}
                  </p>
                )}
              </div>
            </div>

            {/* Place Your Bid form */}
            <div className="mt-6 border-t border-[#262421] pt-6">
              {isLive ? (
                isSeller ? (
                  <div className="flex items-start gap-2.5 border border-[#262421] bg-[#0C0C0B] p-4 text-xs text-[#A49E95]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C7A683]" />
                    <span>This is your own listing. Sellers cannot place bids on their own items.</span>
                  </div>
                ) : user?.suspended ? (
                  <div className="flex items-start gap-2.5 border border-[#E07A7A]/50 bg-[#0C0C0B] p-4 text-xs text-[#E07A7A]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>Your account is suspended and cannot place bids.</span>
                  </div>
                ) : (
                  <form onSubmit={handlePlaceBid} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A49E95]">
                      <label htmlFor="auction-bid-input">
                        Enter your bid (USD, min {money(minNextCents)})
                      </label>
                      <div className="flex gap-1.5">
                        {[0, incCents, incCents * 2].map((extra) => {
                          const suggestedCents = minNextCents + extra;
                          return (
                            <button
                              key={extra}
                              type="button"
                              onClick={() => setBidDollars(String(Math.ceil(suggestedCents / 100)))}
                              className="border border-[#262421] bg-[#0C0C0B] px-2 py-1 font-mono text-[10px] tabular-nums text-[#F5F2EC] hover:border-[#C7A683]"
                            >
                              {money(suggestedCents)}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row">
                      <div className="relative flex-1">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-[#A49E95]">
                          $
                        </span>
                        <input
                          id="auction-bid-input"
                          type="number"
                          step="1"
                          min={Math.ceil(minNextCents / 100)}
                          value={bidDollars}
                          onChange={(e) => setBidDollars(e.target.value)}
                          required
                          className="h-12 w-full border border-[#262421] bg-[#0C0C0B] pl-8 pr-4 font-mono text-sm tabular-nums text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={placingBid}
                        className="inline-flex h-12 shrink-0 items-center justify-center gap-2 bg-[#F5F2EC] px-8 text-xs font-medium uppercase tracking-[0.08em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:opacity-50"
                      >
                        <Gavel className="h-4 w-4" />
                        <span>{placingBid ? 'Submitting...' : user ? 'Place Your Bid' : 'Sign in to Bid'}</span>
                      </button>
                    </div>

                    {bidError && (
                      <p role="alert" className="text-xs text-[#E07A7A]">
                        {bidError}
                      </p>
                    )}
                    {bidSuccess && (
                      <p role="status" className="flex items-center gap-1.5 text-xs text-[#C7A683]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{bidSuccess}</span>
                      </p>
                    )}
                  </form>
                )
              ) : isScheduled ? (
                <p className="border border-[#262421] bg-[#0C0C0B] p-4 text-xs text-[#A49E95]">
                  Bidding opens on {new Date(auction.startTime).toLocaleString()}.
                </p>
              ) : (
                <p className="border border-[#262421] bg-[#0C0C0B] p-4 text-xs text-[#A49E95]">
                  This auction closed on {new Date(auction.endTime).toLocaleString()}.
                </p>
              )}
            </div>

            {/* Schedule & guarantee */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#262421] pt-4 text-[11px] text-[#A49E95]">
              <span>Starts: {new Date(auction.startTime).toLocaleString()}</span>
              <span>Ends: {new Date(auction.endTime).toLocaleString()}</span>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[11px] text-[#A49E95]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#C7A683]" />
              <span>Authenticated by VASTRA Atelier. Personal bidder identities remain private.</span>
            </div>
          </div>

          {/* Complete Bidding History */}
          <div className="border border-[#262421] bg-[#141413] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#F5F2EC]">
                Bidding History ({bids.length})
              </h2>
              <span className="text-[11px] text-[#C7A683]">Live updates enabled</span>
            </div>

            {bids.length === 0 ? (
              <p className="mt-4 text-xs text-[#A49E95]">
                No bids yet. Be the first to open bidding at {money(auction.startingBidCents)}.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#262421] text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                      <th className="py-2 pr-3 font-medium">Bidder</th>
                      <th className="py-2 pr-3 font-medium">Amount</th>
                      <th className="py-2 text-right font-medium">Placed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262421]">
                    {bids.map((b, idx) => (
                      <tr key={b.id} className={b.isCurrentUser ? 'bg-[#1C1B19]' : ''}>
                        <td className="py-2.5 pr-3 text-[#F5F2EC]">
                          <span>{b.bidderLabel}</span>
                          {idx === 0 && (
                            <span className="ml-2 border border-[#C7A683]/60 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.06em] text-[#C7A683]">
                              Highest
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-[#F5F2EC]">
                          {money(b.amountCents)}
                        </td>
                        <td className="py-2.5 text-right text-[11px] text-[#A49E95]">
                          {new Date(b.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Report suspicious auction */}
          <div className="border border-[#262421] bg-[#141413] p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#A49E95]">Notice an issue or suspicious activity?</span>
              <button
                type="button"
                onClick={() => setReportOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs text-[#A49E95] hover:text-[#C7A683]"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{reportOpen ? 'Cancel' : 'Report listing'}</span>
              </button>
            </div>
            {reportFeedback && <p className="mt-2 text-xs text-[#C7A683]">{reportFeedback}</p>}
            {reportOpen && (
              <form onSubmit={handleReportSubmit} className="mt-3 space-y-3">
                <textarea
                  required
                  minLength={10}
                  rows={2}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Describe the concern (minimum 10 characters)..."
                  className="w-full border border-[#262421] bg-[#0C0C0B] p-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={reportSubmitting}
                  className="h-9 border border-[#C7A683] px-4 text-xs text-[#C7A683] hover:bg-[#1C1B19] disabled:opacity-50"
                >
                  {reportSubmitting ? 'Sending...' : 'Submit report'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
