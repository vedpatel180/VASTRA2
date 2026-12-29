import { Clock, Gavel, Plus, Search, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuctionCountdown } from '../components/AuctionCountdown';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import { AUCTION_CATEGORIES, getAuctionStatusLabel } from '../lib/auctions';
import { useLocale } from '../lib/locale-context';
import type { PublicAuctionListing } from '../types';

interface AuctionsViewProps {
  onOpenAuction: (auctionId: string) => void;
  onSellThroughAuction: () => void;
  isSignedIn: boolean;
}

export function AuctionsView({
  onOpenAuction,
  onSellThroughAuction,
  isSignedIn,
}: AuctionsViewProps) {
  const { money } = useLocale();
  const [auctions, setAuctions] = useState<PublicAuctionListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [category, setCategory] = useState<string>('all');
  const [status, setStatus] = useState<'all' | 'live' | 'scheduled' | 'ended'>('all');
  const [sort, setSort] = useState<'ending_soon' | 'highest_bid' | 'lowest_bid' | 'newest' | 'most_bids'>('ending_soon');
  const [search, setSearch] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  const fetchAuctions = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const res = await api.getAuctions({
        category,
        status,
        sort,
        query: search,
        minPriceCents: minPrice.trim() ? Math.round(Number(minPrice) * 100) : null,
        maxPriceCents: maxPrice.trim() ? Math.round(Number(maxPrice) * 100) : null,
      });
      setAuctions(res.auctions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load auction lots.');
    } finally {
      setLoading(false);
    }
  }, [category, status, sort, search, minPrice, maxPrice]);

  useEffect(() => {
    void fetchAuctions(true);
  }, [fetchAuctions]);

  // Real-time SSE updates with silent fallback polling for serverless environments
  useEffect(() => {
    let source: EventSource | null = null;
    try {
      source = new EventSource('/api/auctions/stream');
      const handleBid = (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data) as {
            auctionId: string;
            currentBidCents: number;
            bidCount: number;
            bidderCount: number;
            highestBidderLabel: string;
            reserveMet: boolean;
          };
          setAuctions((prev) =>
            prev.map((a) =>
              a.id === data.auctionId
                ? {
                    ...a,
                    currentBidCents: data.currentBidCents,
                    bidCount: data.bidCount,
                    bidderCount: data.bidderCount,
                    highestBidderLabel: data.highestBidderLabel,
                    reserveMet: data.reserveMet,
                  }
                : a,
            ),
          );
        } catch {
          // ignore malformed SSE frame
        }
      };
      const handleRefresh = () => {
        void fetchAuctions(false);
      };
      source.addEventListener('bid_placed', handleBid);
      source.addEventListener('auction_closed', handleRefresh);
      source.addEventListener('auction_updated', handleRefresh);
    } catch {
      // EventSource unsupported
    }

    const pollId = window.setInterval(() => {
      void fetchAuctions(false);
    }, 15_000);

    return () => {
      source?.close();
      window.clearInterval(pollId);
    };
  }, [fetchAuctions]);

  const metrics = useMemo(() => {
    const nowMs = Date.now();
    const liveCount = auctions.filter((a) => a.status === 'live').length;
    const endingSoonCount = auctions.filter((a) => {
      if (a.status !== 'live') return false;
      const diff = Date.parse(a.endTime) - nowMs;
      return diff > 0 && diff <= 2 * 60 * 60 * 1000;
    }).length;
    const totalBids = auctions.reduce((sum, a) => sum + a.bidCount, 0);
    return { liveCount, endingSoonCount, totalBids };
  }, [auctions]);

  const hasActiveFilters =
    category !== 'all' || status !== 'all' || Boolean(search.trim()) || Boolean(minPrice.trim()) || Boolean(maxPrice.trim());

  const clearFilters = () => {
    setCategory('all');
    setStatus('all');
    setSearch('');
    setMinPrice('');
    setMaxPrice('');
    setSort('ending_soon');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 lg:px-14 lg:py-16">
      {/* Editorial header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[#262421] pb-8 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#C7A683]">
            VASTRA Private Exchange
          </p>
          <h1 className="font-display mt-2 text-4xl font-normal tracking-[0.01em] text-[#F5F2EC] sm:text-5xl">
            Live Auctions
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#A49E95]">
            Bid on authenticated archive outerwear, runway tailoring, and collector garments. Every lot is curated and verified before going live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <div className="flex gap-6 border-l border-[#262421] pl-6">
            <div>
              <p className="font-mono text-2xl font-medium tabular-nums text-[#F5F2EC]">
                {metrics.liveCount}
              </p>
              <p className="text-[11px] uppercase tracking-[0.08em] text-[#A49E95]">Live lots</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-medium tabular-nums text-[#C7A683]">
                {metrics.endingSoonCount}
              </p>
              <p className="text-[11px] uppercase tracking-[0.08em] text-[#A49E95]">Ending soon</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-medium tabular-nums text-[#F5F2EC]">
                {metrics.totalBids}
              </p>
              <p className="text-[11px] uppercase tracking-[0.08em] text-[#A49E95]">Total bids</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSellThroughAuction}
            className="inline-flex h-11 items-center gap-2 bg-[#F5F2EC] px-5 text-xs font-medium uppercase tracking-[0.08em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isSignedIn ? 'Sell through auction' : 'Sign in to sell'}</span>
          </button>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="mt-8 border border-[#262421] bg-[#141413] p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A49E95]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search brand, garment, or lot..."
              aria-label="Search auction listings"
              className="h-10 w-full border border-[#262421] bg-[#0C0C0B] pl-9 pr-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-10 border border-[#262421] bg-[#0C0C0B] px-3 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none lg:col-span-2"
          >
            <option value="all">All categories</option>
            {AUCTION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by auction status"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            className="h-10 border border-[#262421] bg-[#0C0C0B] px-3 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none lg:col-span-2"
          >
            <option value="all">All statuses</option>
            <option value="live">Live now</option>
            <option value="scheduled">Upcoming</option>
            <option value="ended">Ended / Sold</option>
          </select>

          <div className="flex gap-2 lg:col-span-3">
            <input
              type="number"
              min="0"
              placeholder="Min $"
              aria-label="Minimum bid price in USD"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="h-10 w-1/2 border border-[#262421] bg-[#0C0C0B] px-3 text-xs tabular-nums text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
            />
            <input
              type="number"
              min="0"
              placeholder="Max $"
              aria-label="Maximum bid price in USD"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="h-10 w-1/2 border border-[#262421] bg-[#0C0C0B] px-3 text-xs tabular-nums text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
            />
          </div>

          <select
            aria-label="Sort auctions"
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className="h-10 border border-[#262421] bg-[#0C0C0B] px-3 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none lg:col-span-2"
          >
            <option value="ending_soon">Ending soonest</option>
            <option value="highest_bid">Highest bid</option>
            <option value="lowest_bid">Lowest bid</option>
            <option value="most_bids">Most active</option>
            <option value="newest">Newest listings</option>
          </select>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex items-center justify-between border-t border-[#262421] pt-3 text-xs text-[#A49E95]">
            <span>{auctions.length} matching lot{auctions.length === 1 ? '' : 's'}</span>
            <button
              type="button"
              onClick={clearFilters}
              className="text-[#C7A683] underline underline-offset-4 hover:text-[#F5F2EC]"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Results grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 py-10 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="border border-[#262421] bg-[#141413]">
              <div className="aspect-[3/4] animate-pulse bg-[#1C1B19]" />
              <div className="space-y-3 p-5">
                <div className="h-3 w-20 animate-pulse bg-[#262421]" />
                <div className="h-5 w-3/4 animate-pulse bg-[#262421]" />
                <div className="h-9 w-full animate-pulse bg-[#262421]" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="my-12 border border-[#262421] bg-[#141413] p-10 text-center">
          <p className="text-sm text-[#E07A7A]">{error}</p>
          <button
            type="button"
            onClick={() => void fetchAuctions(true)}
            className="mt-4 border border-[#F5F2EC] px-5 py-2.5 text-xs uppercase tracking-[0.08em] text-[#F5F2EC] hover:border-[#C7A683]"
          >
            Retry
          </button>
        </div>
      ) : auctions.length === 0 ? (
        <div className="my-12 border border-[#262421] bg-[#141413] p-12 text-center">
          <Gavel className="mx-auto h-6 w-6 text-[#C7A683]" strokeWidth={1.4} />
          <h2 className="font-display mt-3 text-2xl text-[#F5F2EC]">No auction lots found</h2>
          <p className="mt-2 text-xs text-[#A49E95]">
            Adjust your category, price range, or status filters to explore available archive lots.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-5 bg-[#F5F2EC] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.08em] text-[#0C0C0B]"
            >
              Show all auctions
            </button>
          )}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {auctions.map((auction) => {
            const isEnded = ['ended', 'sold', 'unsold'].includes(auction.status);
            const isScheduled = auction.status === 'scheduled';
            const displayCurrentCents =
              auction.bidCount > 0 ? auction.currentBidCents : auction.startingBidCents;

            return (
              <article
                key={auction.id}
                className="group flex flex-col border border-[#262421] bg-[#141413] transition-colors hover:border-[#C7A683]/60"
              >
                <button
                  type="button"
                  onClick={() => onOpenAuction(auction.id)}
                  className="relative aspect-[3/4] w-full overflow-hidden bg-[#1C1B19] text-left"
                >
                  <ProductImage
                    src={auction.images[0] || ''}
                    alt={auction.title}
                    objectPosition={auction.objectPosition}
                    className="transition-transform duration-500 group-hover:scale-[1.03]"
                  />

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0C0C0B]/90 via-[#0C0C0B]/35 to-transparent" />

                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <span
                      className={`border px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.08em] backdrop-blur-sm ${
                        auction.status === 'live'
                          ? 'border-[#C7A683] bg-[#0C0C0B]/85 text-[#C7A683]'
                          : isScheduled
                            ? 'border-[#F5F2EC]/50 bg-[#0C0C0B]/85 text-[#F5F2EC]'
                            : 'border-[#262421] bg-[#0C0C0B]/85 text-[#A49E95]'
                      }`}
                    >
                      {getAuctionStatusLabel(auction.status)}
                    </span>

                    {auction.userBidStatus === 'winning' && (
                      <span className="border border-[#C7A683] bg-[#C7A683] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#0C0C0B]">
                        Winning
                      </span>
                    )}
                    {auction.userBidStatus === 'outbid' && (
                      <span className="border border-[#E07A7A] bg-[#0C0C0B]/90 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#E07A7A]">
                        Outbid
                      </span>
                    )}
                    {auction.userBidStatus === 'won' && (
                      <span className="border border-[#C7A683] bg-[#C7A683] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#0C0C0B]">
                        Won
                      </span>
                    )}
                  </div>

                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-[#F5F2EC]">
                      <Clock className="h-3.5 w-3.5 text-[#C7A683]" />
                      {isScheduled ? (
                        <span className="font-mono text-[11px] text-[#F5F2EC]">
                          Starts {new Date(auction.startTime).toLocaleDateString()}
                        </span>
                      ) : (
                        <AuctionCountdown
                          endTime={auction.endTime}
                          variant="compact"
                          endedLabel="Auction Ended"
                          onEnded={() => void fetchAuctions(false)}
                        />
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-[#A49E95]">
                      <Users className="h-3 w-3" />
                      {auction.bidderCount}
                    </span>
                  </div>
                </button>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.08em] text-[#A49E95]">
                    <span className="truncate text-[#C7A683]">{auction.brand}</span>
                    <span className="shrink-0">
                      {auction.size} · {auction.condition}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenAuction(auction.id)}
                    className="font-display mt-1.5 line-clamp-1 text-left text-xl font-normal text-[#F5F2EC] transition-colors hover:text-[#C7A683]"
                  >
                    {auction.title}
                  </button>

                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#262421] pt-3.5 text-xs">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                        Starting bid
                      </p>
                      <p className="mt-0.5 font-mono tabular-nums text-[#A49E95]">
                        {money(auction.startingBidCents)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                        {auction.bidCount > 0 ? 'Highest bid' : 'Opening bid'}
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[#F5F2EC]">
                        {money(displayCurrentCents)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between text-[11px] text-[#A49E95]">
                    <span>
                      {auction.bidCount} bid{auction.bidCount === 1 ? '' : 's'}
                    </span>
                    <span>
                      {auction.hasReserve
                        ? auction.reserveMet
                          ? 'Reserve met'
                          : 'Reserve not met'
                        : 'No reserve'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenAuction(auction.id)}
                    className={`mt-5 flex h-11 w-full items-center justify-center gap-2 text-xs font-medium uppercase tracking-[0.08em] transition-colors ${
                      auction.status === 'live'
                        ? 'bg-[#F5F2EC] text-[#0C0C0B] hover:bg-[#DDD7CC]'
                        : 'border border-[#262421] bg-transparent text-[#F5F2EC] hover:border-[#C7A683]'
                    }`}
                  >
                    <Gavel className="h-3.5 w-3.5" />
                    <span>
                      {auction.status === 'live'
                        ? 'Place Bid'
                        : isEnded
                          ? 'View Final Result'
                          : 'Preview Lot'}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
