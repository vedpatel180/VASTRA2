import { Award, CheckCircle2, Flag, Plus, Repeat, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { BATTLE_CATEGORIES, BATTLE_THEMES } from '../lib/fashionBattle';
import type {
  BattleEntry,
  BattleResultRecord,
  CommunityReport,
  FashionBattle,
  SwapListing,
  SwapRequest,
  SwapTransaction,
  UserProfile,
  UserReward,
} from '../types';

interface AdminCommunityPanelProps {
  mode: 'battle' | 'swap';
  customers: UserProfile[];
  onRefreshCustomers?: () => void;
}

export function AdminCommunityPanel({
  mode,
  customers,
  onRefreshCustomers,
}: AdminCommunityPanelProps) {
  const [battles, setBattles] = useState<FashionBattle[]>([]);
  const [entries, setEntries] = useState<BattleEntry[]>([]);
  const [results, setResults] = useState<BattleResultRecord[]>([]);
  const [rewards, setRewards] = useState<UserReward[]>([]);
  const [votesCount, setVotesCount] = useState(0);
  const [reports, setReports] = useState<CommunityReport[]>([]);

  const [swapListings, setSwapListings] = useState<SwapListing[]>([]);
  const [swapRequests, setSwapRequests] = useState<SwapRequest[]>([]);
  const [swapTxs, setSwapTxs] = useState<SwapTransaction[]>([]);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Create Battle form
  const [title, setTitle] = useState('');
  const [theme, setTheme] = useState<string>(BATTLE_THEMES[0]);
  const [category, setCategory] = useState<string>(BATTLE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [entryAId, setEntryAId] = useState('');
  const [entryBId, setEntryBId] = useState('');
  const [durationHours, setDurationHours] = useState('48');

  const loadAll = useCallback(async () => {
    setErr('');
    try {
      if (mode === 'battle') {
        const res = await api.getAdminBattles();
        setBattles(res.battles);
        setEntries(res.entries);
        setResults(res.results);
        setRewards(res.rewards);
        setVotesCount(res.votesCount);
        setReports(res.reports.filter((r) => r.module === 'battle'));
      } else {
        const res = await api.getAdminSwaps();
        setSwapListings(res.listings);
        setSwapRequests(res.requests);
        setSwapTxs(res.transactions);
        setReports(res.reports);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load moderation data.');
    }
  }, [mode]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const approvedEntries = entries.filter((e) => e.status === 'approved');

  const handleCreateBattle = async (e: FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.adminCreateBattle({
        title: title.trim(),
        theme,
        category,
        description: description.trim(),
        entryAId,
        entryBId,
        durationHours: Number(durationHours) || 48,
        startsInHours: 0,
        featured: true,
      });
      setTitle('');
      setDescription('');
      setMsg('New live Fashion Battle created.');
      await loadAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not create battle.');
    }
  };

  const handleModerateEntry = async (id: string, status: 'approved' | 'rejected' | 'removed') => {
    try {
      await api.adminModerateBattleEntry(id, { status });
      setMsg(`Entry marked ${status}.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Moderation failed.');
    }
  };

  const handleFinalize = async (id: string) => {
    try {
      await api.adminFinalizeBattle(id);
      setMsg('Battle finalized and winner recorded.');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not finalize battle.');
    }
  };

  const handleIssueRewards = async (id: string) => {
    try {
      await api.adminIssueBattleRewards(id, {
        badge: 'Weekly Winner',
        points: 500,
        couponPercent: 15,
      });
      setMsg('Winner badge, points, and discount coupon issued.');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not issue rewards.');
    }
  };

  const handleModerateSwap = async (id: string, status: 'available' | 'rejected' | 'removed') => {
    try {
      await api.adminModerateSwapListing(id, { status });
      setMsg(`Swap listing set to ${status}.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Moderation failed.');
    }
  };

  const handleResolveDispute = async (id: string, resolution: 'complete_swap' | 'cancel_and_release') => {
    try {
      await api.adminResolveSwapDispute(id, {
        resolution,
        note: `Admin resolution: ${resolution.replace(/_/g, ' ')}.`,
      });
      setMsg('Swap dispute resolved.');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not resolve dispute.');
    }
  };

  const handleReportStatus = async (id: string, status: 'reviewed' | 'dismissed' | 'resolved') => {
    try {
      await api.adminUpdateCommunityReport(id, status);
      setMsg(`Report marked ${status}.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not update report.');
    }
  };

  const handleToggleSuspend = async (u: UserProfile) => {
    try {
      await api.adminSetUserSuspended(u.id, !u.suspended, u.suspended ? undefined : 'Community moderation');
      setMsg(`${u.fullName} ${u.suspended ? 'reinstated' : 'suspended'}.`);
      onRefreshCustomers?.();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not update account status.');
    }
  };

  return (
    <div className="space-y-8">
      {err && (
        <div className="border border-[#7c3b34] bg-[#241615] px-4 py-3 text-xs text-[#f3b3ac]">
          {err}
        </div>
      )}
      {msg && (
        <div className="border border-[#C7A683]/60 bg-[#1C1B19] px-4 py-3 text-xs text-[#F5F2EC]">
          {msg}
        </div>
      )}

      {mode === 'battle' ? (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <StatCard label="Battles" value={battles.length} />
            <StatCard label="Pending Entries" value={entries.filter((e) => e.status === 'pending_approval').length} />
            <StatCard label="Verified Votes" value={votesCount} />
            <StatCard label="Rewards Issued" value={rewards.length} />
          </div>

          {/* Pending Outfit Approvals */}
          <section className="border border-[#262421] bg-[#141413] p-5">
            <h3 className="mb-4 font-display text-xl text-[#F5F2EC]">Outfit Submissions Queue</h3>
            <div className="space-y-3">
              {entries.slice(0, 12).map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-4 border border-[#262421] bg-[#0C0C0B] p-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[#F5F2EC]">{entry.title}</p>
                    <p className="text-xs text-[#A49E95]">
                      by {entry.creatorName} · {entry.theme} · {entry.category}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="border border-[#262421] px-2 py-0.5 font-mono text-[10px] uppercase text-[#C7A683]">
                      {entry.status.replace(/_/g, ' ')}
                    </span>
                    {entry.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleModerateEntry(entry.id, 'approved')}
                        className="bg-[#C7A683] px-2.5 py-1 text-[10px] font-medium uppercase text-[#0C0C0B]"
                      >
                        Approve
                      </button>
                    )}
                    {entry.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => handleModerateEntry(entry.id, 'rejected')}
                        className="border border-[#262421] px-2.5 py-1 text-[10px] uppercase text-[#A49E95]"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Create Battle */}
          <section className="border border-[#262421] bg-[#141413] p-5">
            <h3 className="mb-4 inline-flex items-center gap-2 font-display text-xl text-[#F5F2EC]">
              <Plus className="h-4 w-4 text-[#C7A683]" /> Create New Battle
            </h3>
            <form onSubmit={handleCreateBattle} className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Battle title"
                className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC]"
              />
              <input
                type="number"
                min={1}
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
                placeholder="Duration (hours)"
                className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC]"
              />
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC]"
              >
                {BATTLE_THEMES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC]"
              >
                {BATTLE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                required
                value={entryAId}
                onChange={(e) => setEntryAId(e.target.value)}
                className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC]"
              >
                <option value="">Select Approved Outfit A</option>
                {approvedEntries.map((e) => (
                  <option key={e.id} value={e.id}>{e.title} ({e.creatorName})</option>
                ))}
              </select>
              <select
                required
                value={entryBId}
                onChange={(e) => setEntryBId(e.target.value)}
                className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC]"
              >
                <option value="">Select Approved Outfit B</option>
                {approvedEntries.map((e) => (
                  <option key={e.id} value={e.id}>{e.title} ({e.creatorName})</option>
                ))}
              </select>
              <input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Battle description..."
                className="border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC] sm:col-span-2"
              />
              <button
                type="submit"
                className="bg-[#C7A683] px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] text-[#0C0C0B] sm:w-fit"
              >
                Launch Battle
              </button>
            </form>
          </section>

          {/* Manage Battles & Rewards */}
          <section className="border border-[#262421] bg-[#141413] p-5">
            <h3 className="mb-4 inline-flex items-center gap-2 font-display text-xl text-[#F5F2EC]">
              <Trophy className="h-4 w-4 text-[#C7A683]" /> Battles & Reward Issuance
            </h3>
            <div className="space-y-3">
              {battles.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-4 border border-[#262421] bg-[#0C0C0B] p-4"
                >
                  <div>
                    <p className="text-sm font-medium text-[#F5F2EC]">{b.title}</p>
                    <p className="mt-0.5 font-mono text-xs text-[#A49E95]">
                      {b.status} · {b.votesA} vs {b.votesB} votes ({b.totalVotes} total)
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {b.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => handleFinalize(b.id)}
                        className="border border-[#F5F2EC] px-3 py-1 text-[10px] uppercase text-[#F5F2EC]"
                      >
                        Finalize Result
                      </button>
                    )}
                    {!b.rewardsIssued && (
                      <button
                        type="button"
                        onClick={() => handleIssueRewards(b.id)}
                        className="inline-flex items-center gap-1 bg-[#C7A683] px-3 py-1 text-[10px] font-medium uppercase text-[#0C0C0B]"
                      >
                        <Award className="h-3 w-3" /> Issue Rewards
                      </button>
                    )}
                    {b.rewardsIssued && (
                      <span className="inline-flex items-center gap-1 text-[10px] uppercase text-[#C7A683]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Rewards Issued
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {results.length > 0 && (
              <p className="mt-4 text-xs text-[#A49E95]">
                {results.length} finalized result(s) archived.
              </p>
            )}
          </section>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <StatCard label="Swap Listings" value={swapListings.length} />
            <StatCard label="Swap Requests" value={swapRequests.length} />
            <StatCard label="Transactions" value={swapTxs.length} />
            <StatCard label="Disputes" value={swapTxs.filter((t) => t.stage === 'disputed').length} />
          </div>

          {/* Moderate Swap Listings */}
          <section className="border border-[#262421] bg-[#141413] p-5">
            <h3 className="mb-4 inline-flex items-center gap-2 font-display text-xl text-[#F5F2EC]">
              <Repeat className="h-4 w-4 text-[#C7A683]" /> Swap Listings Moderation
            </h3>
            <div className="space-y-3">
              {swapListings.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 border border-[#262421] bg-[#0C0C0B] p-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[#F5F2EC]">{item.title}</p>
                    <p className="text-xs text-[#A49E95]">
                      {item.ownerName} · {item.brand} · {item.category} · {item.size}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="border border-[#262421] px-2 py-0.5 font-mono text-[10px] uppercase text-[#C7A683]">
                      {item.status}
                    </span>
                    {item.status !== 'available' && item.status !== 'reserved' && item.status !== 'swapped' && (
                      <button
                        type="button"
                        onClick={() => handleModerateSwap(item.id, 'available')}
                        className="bg-[#C7A683] px-2.5 py-1 text-[10px] font-medium uppercase text-[#0C0C0B]"
                      >
                        Approve
                      </button>
                    )}
                    {item.status !== 'removed' && (
                      <button
                        type="button"
                        onClick={() => handleModerateSwap(item.id, 'removed')}
                        className="border border-[#262421] px-2.5 py-1 text-[10px] uppercase text-[#f3b3ac]"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Transactions & Dispute Resolution */}
          <section className="border border-[#262421] bg-[#141413] p-5">
            <h3 className="mb-4 font-display text-xl text-[#F5F2EC]">
              Swap Transactions & Disputes
            </h3>
            <div className="space-y-3">
              {swapTxs.map((tx) => (
                <div
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-4 border border-[#262421] bg-[#0C0C0B] p-4"
                >
                  <div>
                    <p className="text-sm font-medium text-[#F5F2EC]">
                      {tx.listingATitle} ↔ {tx.listingBTitle}
                    </p>
                    <p className="text-xs text-[#A49E95]">
                      {tx.userAName} & {tx.userBName} · Stage: {tx.stage}
                    </p>
                    {tx.disputeReason && (
                      <p className="mt-1 text-xs text-[#f3b3ac]">Dispute: {tx.disputeReason}</p>
                    )}
                  </div>
                  {tx.stage === 'disputed' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleResolveDispute(tx.id, 'complete_swap')}
                        className="bg-[#C7A683] px-3 py-1 text-[10px] font-medium uppercase text-[#0C0C0B]"
                      >
                        Complete Swap
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveDispute(tx.id, 'cancel_and_release')}
                        className="border border-[#262421] px-3 py-1 text-[10px] uppercase text-[#f3b3ac]"
                      >
                        Release Items
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Suspend / Reinstate Users */}
          {customers.length > 0 && (
            <section className="border border-[#262421] bg-[#141413] p-5">
              <h3 className="mb-4 font-display text-xl text-[#F5F2EC]">Member Accounts</h3>
              <div className="space-y-2">
                {customers.slice(0, 10).map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between border border-[#262421] bg-[#0C0C0B] px-4 py-2.5 text-xs"
                  >
                    <span className="text-[#F5F2EC]">
                      {u.fullName}{' '}
                      <span className="text-[#A49E95]">({u.email || u.phone})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleSuspend(u)}
                      className={`border px-2.5 py-1 text-[10px] uppercase ${
                        u.suspended
                          ? 'border-[#C7A683] text-[#C7A683]'
                          : 'border-[#262421] text-[#f3b3ac]'
                      }`}
                    >
                      {u.suspended ? 'Reinstate' : 'Suspend'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Shared Reports */}
      <section className="border border-[#262421] bg-[#141413] p-5">
        <h3 className="mb-4 inline-flex items-center gap-2 font-display text-xl text-[#F5F2EC]">
          <Flag className="h-4 w-4 text-[#C7A683]" /> Reports Queue
        </h3>
        {reports.length === 0 ? (
          <p className="text-xs text-[#A49E95]">No reports submitted for this module.</p>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-4 border border-[#262421] bg-[#0C0C0B] p-3.5"
              >
                <div>
                  <p className="text-sm font-medium text-[#F5F2EC]">{r.targetLabel}</p>
                  <p className="text-xs text-[#A49E95]">
                    Reported by {r.reporterName}: {r.reason}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase text-[#C7A683]">{r.status}</span>
                  {r.status === 'open' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleReportStatus(r.id, 'resolved')}
                        className="bg-[#C7A683] px-2.5 py-1 text-[10px] font-medium uppercase text-[#0C0C0B]"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReportStatus(r.id, 'dismissed')}
                        className="border border-[#262421] px-2.5 py-1 text-[10px] uppercase text-[#A49E95]"
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-[#262421] bg-[#141413] p-4">
      <p className="text-[10px] uppercase tracking-[0.1em] text-[#A49E95]">{label}</p>
      <p className="mt-1 font-mono text-2xl tabular-nums text-[#F5F2EC]">{value}</p>
    </div>
  );
}
