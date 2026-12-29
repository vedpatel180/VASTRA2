import {
  Award,
  Bell,
  Check,
  Repeat,
  ShieldCheck,
  Star,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { getBattleStatusLabel } from '../lib/fashionBattle';
import { SWAP_REQUEST_STATUS_LABELS } from '../lib/fashionSwap';
import type {
  BattleDashboardData,
  CommunityNotification,
  SwapListing,
  SwapOwnerSummary,
  SwapRequest,
  SwapReview,
  SwapTransaction,
} from '../types';
import { SwapChatAndTxPanel } from './SwapChatAndTxPanel';

interface CommunityAccountPanelProps {
  mode: 'battle' | 'swap';
  currentUserId: string;
  onOpenBattle: (battleId: string) => void;
  onOpenSwap: (listingId: string) => void;
  onGoToBattleHome: () => void;
  onGoToSwapHome: () => void;
}

export function CommunityAccountPanel({
  mode,
  currentUserId,
  onOpenBattle,
  onOpenSwap,
  onGoToBattleHome,
  onGoToSwapHome,
}: CommunityAccountPanelProps) {
  const [battleSub, setBattleSub] = useState<
    'submissions' | 'active' | 'votes' | 'history' | 'wins' | 'rewards' | 'alerts'
  >('submissions');
  const [swapSub, setSwapSub] = useState<
    'listings' | 'requests' | 'transactions' | 'reviews' | 'alerts'
  >('listings');

  const [battleData, setBattleData] = useState<BattleDashboardData | null>(null);
  const [swapListings, setSwapListings] = useState<SwapListing[]>([]);
  const [incoming, setIncoming] = useState<SwapRequest[]>([]);
  const [outgoing, setOutgoing] = useState<SwapRequest[]>([]);
  const [transactions, setTransactions] = useState<SwapTransaction[]>([]);
  const [reviewsReceived, setReviewsReceived] = useState<SwapReview[]>([]);
  const [summary, setSummary] = useState<SwapOwnerSummary | null>(null);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<CommunityNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const notifRes = await api.getCommunityNotifications();
      setNotifications(notifRes.notifications);

      if (mode === 'battle') {
        const res = await api.getMyBattlesDashboard();
        setBattleData(res);
      } else {
        const res = await api.getMySwapsDashboard();
        setSwapListings(res.myListings);
        setIncoming(res.incomingRequests);
        setOutgoing(res.outgoingRequests);
        setTransactions(res.myTransactions);
        setReviewsReceived(res.reviewsReceived);
        setSummary(res.summary);
        if (!activeRequestId) {
          const first = res.incomingRequests[0]?.id || res.outgoingRequests[0]?.id || null;
          setActiveRequestId(first);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard activity.');
    } finally {
      setLoading(false);
    }
  }, [mode, activeRequestId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleMarkRead = async (id: string) => {
    try {
      await api.markCommunityNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch {
      // silent
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllCommunityNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // silent
    }
  };

  const handleDeleteListing = async (id: string) => {
    setError('');
    try {
      await api.deleteSwapListing(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove listing.');
    }
  };

  const moduleNotifs = notifications.filter((n) => n.module === mode);

  if (loading && !battleData && swapListings.length === 0 && incoming.length === 0 && outgoing.length === 0) {
    return (
      <div className="border border-[#262421] bg-[#141413] p-8 text-center text-sm text-[#A49E95]">
        Loading {mode === 'battle' ? 'Fashion Battle' : 'Fashion Swap'} dashboard...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="border border-[#7c3b34] bg-[#241615] px-4 py-3 text-xs text-[#f3b3ac]">
          {error}
        </div>
      )}

      {mode === 'battle' && battleData ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262421] pb-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'submissions', label: `Submissions (${battleData.mySubmissions.length})` },
                  { id: 'active', label: `Active (${battleData.myActiveBattles.length})` },
                  { id: 'votes', label: `Votes (${battleData.myVotes.length})` },
                  { id: 'history', label: `History (${battleData.myBattleHistory.length})` },
                  { id: 'wins', label: `Wins (${battleData.myWins.length})` },
                  { id: 'rewards', label: `Rewards (${battleData.myRewards.length})` },
                  {
                    id: 'alerts',
                    label: `Alerts (${moduleNotifs.filter((n) => !n.read).length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBattleSub(tab.id)}
                  className={`border px-3 py-1.5 text-[11px] uppercase tracking-[0.08em] ${
                    battleSub === tab.id
                      ? 'border-[#F5F2EC] bg-[#F5F2EC] text-[#0C0C0B]'
                      : 'border-[#262421] bg-[#141413] text-[#A49E95] hover:text-[#F5F2EC]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onGoToBattleHome}
              className="text-xs uppercase tracking-[0.1em] text-[#C7A683] underline"
            >
              Open Fashion Battle
            </button>
          </div>

          {battleSub === 'submissions' && (
            <div className="space-y-3">
              {battleData.mySubmissions.length === 0 ? (
                <p className="border border-[#262421] bg-[#141413] p-6 text-sm text-[#A49E95]">
                  You haven’t submitted any outfits yet.
                </p>
              ) : (
                battleData.mySubmissions.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-4 border border-[#262421] bg-[#141413] p-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#F5F2EC]">{entry.title}</p>
                      <p className="mt-0.5 text-xs text-[#A49E95]">
                        {entry.theme} · {entry.category}
                      </p>
                      {entry.rejectionReason && (
                        <p className="mt-1 text-xs text-[#f3b3ac]">
                          Note: {entry.rejectionReason}
                        </p>
                      )}
                    </div>
                    <span className="border border-[#C7A683]/50 px-2.5 py-1 font-mono text-[10px] uppercase text-[#C7A683]">
                      {entry.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {(battleSub === 'active' || battleSub === 'history') && (
            <div className="space-y-3">
              {(battleSub === 'active' ? battleData.myActiveBattles : battleData.myBattleHistory)
                .length === 0 ? (
                <p className="border border-[#262421] bg-[#141413] p-6 text-sm text-[#A49E95]">
                  No {battleSub === 'active' ? 'active' : 'past'} battles found.
                </p>
              ) : (
                (battleSub === 'active'
                  ? battleData.myActiveBattles
                  : battleData.myBattleHistory
                ).map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-4 border border-[#262421] bg-[#141413] p-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#F5F2EC]">{b.title}</p>
                      <p className="mt-0.5 text-xs text-[#A49E95]">
                        {getBattleStatusLabel(b.status)} · {b.totalVotes} total votes
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenBattle(b.id)}
                      className="border border-[#F5F2EC] px-3 py-1.5 text-[11px] uppercase tracking-[0.1em] text-[#F5F2EC]"
                    >
                      Open Arena
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {battleSub === 'votes' && (
            <div className="space-y-3">
              {battleData.myVotes.length === 0 ? (
                <p className="border border-[#262421] bg-[#141413] p-6 text-sm text-[#A49E95]">
                  You haven’t voted in any Fashion Battles yet.
                </p>
              ) : (
                battleData.myVotes.map((v) => (
                  <div
                    key={`${v.battle.id}-${v.votedAt}`}
                    className="flex flex-wrap items-center justify-between gap-4 border border-[#262421] bg-[#141413] p-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#F5F2EC]">{v.battle.title}</p>
                      <p className="mt-0.5 text-xs text-[#C7A683]">
                        Voted for Outfit {v.side} · {new Date(v.votedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenBattle(v.battle.id)}
                      className="border border-[#262421] px-3 py-1.5 text-[11px] uppercase text-[#F5F2EC]"
                    >
                      View Results
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {battleSub === 'wins' && (
            <div className="space-y-3">
              {battleData.myWins.length === 0 ? (
                <p className="border border-[#262421] bg-[#141413] p-6 text-sm text-[#A49E95]">
                  No battle victories recorded yet.
                </p>
              ) : (
                battleData.myWins.map((win) => (
                  <div
                    key={win.id}
                    className="flex items-center justify-between border border-[#C7A683]/60 bg-[#1C1B19] p-4"
                  >
                    <div className="flex items-center gap-3">
                      <Trophy className="h-4 w-4 text-[#C7A683]" />
                      <div>
                        <p className="text-sm font-medium text-[#F5F2EC]">{win.battleTitle}</p>
                        <p className="text-xs text-[#A49E95]">{win.theme}</p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-[#C7A683]">
                      {win.votesA}–{win.votesB}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {battleSub === 'rewards' && (
            <div className="space-y-3">
              {battleData.myRewards.length === 0 ? (
                <p className="border border-[#262421] bg-[#141413] p-6 text-sm text-[#A49E95]">
                  No badges or reward coupons issued yet.
                </p>
              ) : (
                battleData.myRewards.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-4 border border-[#C7A683]/50 bg-[#141413] p-4"
                  >
                    <div className="flex items-center gap-3">
                      <Award className="h-5 w-5 text-[#C7A683]" />
                      <div>
                        <p className="text-sm font-medium text-[#F5F2EC]">{r.badge}</p>
                        <p className="text-xs text-[#A49E95]">
                          {r.battleTitle} · {r.points} pts
                        </p>
                      </div>
                    </div>
                    {r.couponCode && (
                      <div className="text-right">
                        <p className="font-mono text-xs text-[#C7A683]">{r.couponCode}</p>
                        <p className="text-[11px] text-[#A49E95]">{r.couponDiscountLabel}</p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {battleSub === 'alerts' && (
            <NotificationsList
              items={moduleNotifs}
              onMarkRead={handleMarkRead}
              onMarkAll={handleMarkAllRead}
            />
          )}
        </>
      ) : (
        <>
          {/* Swap Dashboard */}
          {summary && (
            <div className="grid gap-3 border border-[#262421] bg-[#141413] p-4 sm:grid-cols-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] text-[#A49E95]">Completed Swaps</p>
                <p className="mt-1 font-mono text-xl text-[#F5F2EC]">{summary.completedSwaps}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] text-[#A49E95]">Average Rating</p>
                <p className="mt-1 inline-flex items-center gap-1 font-mono text-xl text-[#C7A683]">
                  <Star className="h-4 w-4 fill-[#C7A683]" />
                  {summary.averageRating > 0 ? summary.averageRating.toFixed(1) : 'New'}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] text-[#A49E95]">Reliability</p>
                <p className="mt-1 font-mono text-xl text-[#F5F2EC]">{summary.reliabilityPercent}%</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] text-[#A49E95]">Status</p>
                <p className="mt-1 inline-flex items-center gap-1 text-sm text-[#C7A683]">
                  <ShieldCheck className="h-4 w-4" />
                  {summary.verified ? 'Verified Swapper' : 'New Collector'}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262421] pb-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'listings', label: `My Listings (${swapListings.length})` },
                  { id: 'requests', label: `Requests & Chats (${incoming.length + outgoing.length})` },
                  { id: 'transactions', label: `Transactions (${transactions.length})` },
                  { id: 'reviews', label: `Reviews (${reviewsReceived.length})` },
                  {
                    id: 'alerts',
                    label: `Alerts (${moduleNotifs.filter((n) => !n.read).length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSwapSub(tab.id)}
                  className={`border px-3 py-1.5 text-[11px] uppercase tracking-[0.08em] ${
                    swapSub === tab.id
                      ? 'border-[#F5F2EC] bg-[#F5F2EC] text-[#0C0C0B]'
                      : 'border-[#262421] bg-[#141413] text-[#A49E95] hover:text-[#F5F2EC]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onGoToSwapHome}
              className="text-xs uppercase tracking-[0.1em] text-[#C7A683] underline"
            >
              Open Swap Zone
            </button>
          </div>

          {swapSub === 'listings' && (
            <div className="space-y-3">
              {swapListings.length === 0 ? (
                <p className="border border-[#262421] bg-[#141413] p-6 text-sm text-[#A49E95]">
                  You have no active swap listings yet.
                </p>
              ) : (
                swapListings.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-4 border border-[#262421] bg-[#141413] p-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#F5F2EC]">{item.title}</p>
                      <p className="mt-0.5 text-xs text-[#A49E95]">
                        {item.brand} · Size {item.size} · {item.condition}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="border border-[#262421] px-2 py-1 font-mono text-[10px] uppercase text-[#C7A683]">
                        {item.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenSwap(item.id)}
                        className="border border-[#262421] px-3 py-1.5 text-[11px] uppercase text-[#F5F2EC]"
                      >
                        View
                      </button>
                      {(item.status === 'available' || item.status === 'rejected') && (
                        <button
                          type="button"
                          onClick={() => handleDeleteListing(item.id)}
                          aria-label={`Remove ${item.title}`}
                          className="border border-[#262421] p-1.5 text-[#A49E95] hover:text-[#f3b3ac]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {swapSub === 'requests' && (
            <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
              <div className="space-y-2">
                {[...incoming, ...outgoing].length === 0 ? (
                  <p className="border border-[#262421] bg-[#141413] p-5 text-xs text-[#A49E95]">
                    No swap requests or conversations yet.
                  </p>
                ) : (
                  [...incoming, ...outgoing].map((r) => {
                    const isInc = r.targetOwnerId === currentUserId;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setActiveRequestId(r.id)}
                        className={`w-full border p-3.5 text-left transition-colors ${
                          activeRequestId === r.id
                            ? 'border-[#C7A683] bg-[#1C1B19]'
                            : 'border-[#262421] bg-[#141413] hover:border-[#C7A683]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.08em]">
                          <span className="text-[#C7A683]">{isInc ? 'Incoming' : 'Outgoing'}</span>
                          <span className="text-[#A49E95]">
                            {SWAP_REQUEST_STATUS_LABELS[r.status] || r.status}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-[#F5F2EC]">
                          {r.offeredListingTitle} ↔ {r.targetListingTitle}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#A49E95]">
                          With {isInc ? r.requesterName : r.targetOwnerName}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>

              <div>
                {activeRequestId ? (
                  <SwapChatAndTxPanel
                    requestId={activeRequestId}
                    currentUserId={currentUserId}
                    onUpdated={() => void loadData()}
                  />
                ) : (
                  <div className="flex h-48 items-center justify-center border border-[#262421] bg-[#141413] text-xs text-[#A49E95]">
                    <Repeat className="mr-2 h-4 w-4 text-[#C7A683]" />
                    Select a swap thread to view messages and transaction stages.
                  </div>
                )}
              </div>
            </div>
          )}

          {swapSub === 'transactions' && (
            <div className="space-y-3">
              {transactions.length === 0 ? (
                <p className="border border-[#262421] bg-[#141413] p-6 text-sm text-[#A49E95]">
                  No active or completed swap transactions yet.
                </p>
              ) : (
                transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-4 border border-[#262421] bg-[#141413] p-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#F5F2EC]">
                        {tx.listingATitle} ↔ {tx.listingBTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-[#A49E95]">{tx.agreedTerms}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="border border-[#C7A683]/50 px-2.5 py-1 font-mono text-[10px] uppercase text-[#C7A683]">
                        {tx.stage.replace(/_/g, ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRequestId(tx.requestId);
                          setSwapSub('requests');
                        }}
                        className="border border-[#F5F2EC] px-3 py-1.5 text-[11px] uppercase text-[#F5F2EC]"
                      >
                        Manage
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {swapSub === 'reviews' && (
            <div className="space-y-3">
              {reviewsReceived.length === 0 ? (
                <p className="border border-[#262421] bg-[#141413] p-6 text-sm text-[#A49E95]">
                  No verified swap reviews received yet.
                </p>
              ) : (
                reviewsReceived.map((rev) => (
                  <div key={rev.id} className="border border-[#262421] bg-[#141413] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-[#F5F2EC]">{rev.reviewerName}</span>
                      <span className="font-mono text-xs text-[#C7A683]">
                        {'★'.repeat(rev.rating)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#A49E95]">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {swapSub === 'alerts' && (
            <NotificationsList
              items={moduleNotifs}
              onMarkRead={handleMarkRead}
              onMarkAll={handleMarkAllRead}
            />
          )}
        </>
      )}
    </div>
  );
}

function NotificationsList({
  items,
  onMarkRead,
  onMarkAll,
}: {
  items: CommunityNotification[];
  onMarkRead: (id: string) => void;
  onMarkAll: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.1em] text-[#A49E95]">
          <Bell className="h-3.5 w-3.5 text-[#C7A683]" />
          Activity Alerts
        </span>
        {items.some((n) => !n.read) && (
          <button
            type="button"
            onClick={onMarkAll}
            className="text-xs text-[#C7A683] underline"
          >
            Mark all read
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="border border-[#262421] bg-[#141413] p-6 text-sm text-[#A49E95]">
          You’re all caught up.
        </p>
      ) : (
        items.map((n) => (
          <div
            key={n.id}
            className={`flex items-start justify-between gap-4 border p-4 ${
              n.read ? 'border-[#262421] bg-[#141413]' : 'border-[#C7A683]/50 bg-[#1C1B19]'
            }`}
          >
            <div>
              <p className="text-sm font-medium text-[#F5F2EC]">{n.title}</p>
              <p className="mt-1 text-xs text-[#A49E95]">{n.message}</p>
            </div>
            {!n.read && (
              <button
                type="button"
                onClick={() => onMarkRead(n.id)}
                className="inline-flex shrink-0 items-center gap-1 border border-[#262421] px-2.5 py-1 text-[10px] uppercase text-[#C7A683]"
              >
                <Check className="h-3 w-3" /> Read
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}
