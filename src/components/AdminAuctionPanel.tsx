import {
  Ban,
  Check,
  CheckCircle2,
  Flag,
  Gavel,
  Pencil,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { AUCTION_CATEGORIES, getAuctionStatusLabel } from '../lib/auctions';
import { useLocale } from '../lib/locale-context';
import type {
  AuctionBidRecord,
  AuctionListing,
  AuctionPaymentStatus,
  AuctionReport,
  Order,
  UserProfile,
} from '../types';
import { ProductImage } from './ProductImage';

interface AdminAuctionData {
  stats: {
    totalListings: number;
    liveCount: number;
    pendingApprovalCount: number;
    openReportsCount: number;
    totalBids: number;
    settledVolumeCents: number;
  };
  auctions: AuctionListing[];
  bids: AuctionBidRecord[];
  winners: Array<{
    auctionId: string;
    title: string;
    winnerId: string | null | undefined;
    winnerLabel: string | null | undefined;
    winningBidCents: number;
    paymentStatus: AuctionPaymentStatus;
    paymentDeadline?: string | null;
    paymentRef?: string | null;
    orderNumber?: string | null;
  }>;
  reports: AuctionReport[];
  transactions: Order[];
  users: UserProfile[];
}

export function AdminAuctionPanel() {
  const { money } = useLocale();
  const [data, setData] = useState<AdminAuctionData | null>(null);
  const [subTab, setSubTab] = useState<'listings' | 'bids' | 'winners' | 'reports' | 'users'>('listings');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [feedbackIsError, setFeedbackIsError] = useState(false);

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [editingAuction, setEditingAuction] = useState<AuctionListing | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editReserveDollars, setEditReserveDollars] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const inputClass =
    'h-9 border border-[#262421] bg-[#0C0C0B] px-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminAuctions();
      setData(res);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load admin auction data.');
      setFeedbackIsError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAction = async (
    id: string,
    payload: Parameters<typeof api.adminUpdateAuction>[1],
    successMsg: string,
  ) => {
    setFeedback('');
    setFeedbackIsError(false);
    try {
      await api.adminUpdateAuction(id, payload);
      setRejectingId(null);
      setRejectReason('');
      setEditingAuction(null);
      await load();
      setFeedback(successMsg);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update auction listing.');
      setFeedbackIsError(true);
    }
  };

  const handleReportStatus = async (reportId: string, status: AuctionReport['status']) => {
    setFeedback('');
    setFeedbackIsError(false);
    try {
      await api.adminUpdateAuctionReport(reportId, status);
      await load();
      setFeedback(`Report marked ${status}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update report.');
      setFeedbackIsError(true);
    }
  };

  const handleSuspendToggle = async (user: UserProfile) => {
    setFeedback('');
    setFeedbackIsError(false);
    const nextSuspended = !user.suspended;
    try {
      await api.adminSetUserSuspended(
        user.id,
        nextSuspended,
        nextSuspended ? 'Suspended by admin for suspicious bidding activity.' : undefined,
      );
      await load();
      setFeedback(
        nextSuspended ? `Suspended ${user.email || user.fullName}.` : `Reinstated ${user.email || user.fullName}.`,
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update user status.');
      setFeedbackIsError(true);
    }
  };

  if (loading && !data) {
    return <p className="py-10 text-xs text-[#A49E95]">Loading auction management console...</p>;
  }

  if (!data) {
    return <p className="py-10 text-xs text-[#E07A7A]">{feedback || 'Unable to load auction data.'}</p>;
  }

  return (
    <div className="mt-8 space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        {[
          { label: 'Total lots', value: String(data.stats.totalListings) },
          { label: 'Live now', value: String(data.stats.liveCount) },
          { label: 'Pending review', value: String(data.stats.pendingApprovalCount), accent: data.stats.pendingApprovalCount > 0 },
          { label: 'Total bids', value: String(data.stats.totalBids) },
          { label: 'Open reports', value: String(data.stats.openReportsCount), warn: data.stats.openReportsCount > 0 },
          { label: 'Settled volume', value: money(data.stats.settledVolumeCents) },
        ].map((kpi) => (
          <div key={kpi.label} className="border border-[#262421] bg-[#141413] p-4">
            <p className="text-[11px] text-[#A49E95]">{kpi.label}</p>
            <p
              className={`font-display mt-1.5 text-2xl tabular-nums ${
                kpi.warn ? 'text-[#E07A7A]' : kpi.accent ? 'text-[#C7A683]' : 'text-[#F5F2EC]'
              }`}
            >
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#262421] pb-4">
        {[
          { id: 'listings', label: `Listings (${data.auctions.length})` },
          { id: 'bids', label: `Bids Activity (${data.bids.length})` },
          { id: 'winners', label: `Winners & Transactions (${data.winners.length})` },
          { id: 'reports', label: `Reports (${data.reports.length})` },
          { id: 'users', label: `Users & Risk (${data.users.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setSubTab(t.id as typeof subTab);
              setFeedback('');
            }}
            className={`border px-4 py-2 text-xs tracking-[0.04em] transition-colors ${
              subTab === t.id
                ? 'border-[#C7A683] bg-[#1C1B19] text-[#F5F2EC]'
                : 'border-[#262421] bg-[#0C0C0B] text-[#A49E95] hover:text-[#F5F2EC]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <p role={feedbackIsError ? 'alert' : 'status'} className={`text-xs ${feedbackIsError ? 'text-[#E07A7A]' : 'text-[#C7A683]'}`}>
          {feedback}
        </p>
      )}

      {/* LISTINGS */}
      {subTab === 'listings' && (
        <div className="space-y-4">
          {editingAuction && (
            <div className="border border-[#C7A683]/60 bg-[#141413] p-5">
              <div className="flex items-center justify-between border-b border-[#262421] pb-3">
                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#F5F2EC]">
                  Edit auction lot: {editingAuction.id}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingAuction(null)}
                  className="text-[#A49E95] hover:text-[#F5F2EC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} placeholder="Title" className={inputClass} />
                <select value={editCategory} onChange={(e) => setEditCategory(e.target.value)} className={inputClass}>
                  {AUCTION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  value={editReserveDollars}
                  onChange={(e) => setEditReserveDollars(e.target.value)}
                  placeholder="Reserve USD (blank = none)"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <textarea
                rows={2}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="mt-3 w-full border border-[#262421] bg-[#0C0C0B] p-3 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
              />
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void handleAction(
                      editingAuction.id,
                      {
                        action: 'edit',
                        title: editTitle.trim(),
                        category: editCategory,
                        description: editDesc.trim(),
                        reservePriceCents: editReserveDollars.trim()
                          ? Math.round(Number(editReserveDollars) * 100)
                          : null,
                      },
                      'Auction listing updated.',
                    )
                  }
                  className="h-9 bg-[#F5F2EC] px-4 text-xs font-medium text-[#0C0C0B]"
                >
                  Save changes
                </button>
                <button
                  type="button"
                  onClick={() => setEditingAuction(null)}
                  className="h-9 border border-[#262421] px-4 text-xs text-[#A49E95]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto border border-[#262421] bg-[#141413]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#262421] text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                  <th className="p-3 font-medium">Lot</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Starting / Current</th>
                  <th className="p-3 font-medium">Bids</th>
                  <th className="p-3 font-medium">Seller</th>
                  <th className="p-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262421]">
                {data.auctions.map((a) => (
                  <tr key={a.id}>
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-9 shrink-0 overflow-hidden border border-[#262421]">
                          <ProductImage src={a.images[0] || ''} alt={a.title} objectPosition={a.objectPosition} />
                        </div>
                        <div className="min-w-0">
                          <p className="max-w-[240px] truncate font-medium text-[#F5F2EC]">{a.title}</p>
                          <p className="text-[11px] text-[#A49E95]">
                            {a.brand} · {a.category} · {a.size}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap p-3">
                      <span
                        className={`border px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] ${
                          a.status === 'live'
                            ? 'border-[#C7A683] text-[#C7A683]'
                            : a.status === 'pending_approval'
                              ? 'border-[#F5F2EC] text-[#F5F2EC]'
                              : a.status === 'rejected' || a.status === 'removed'
                                ? 'border-[#E07A7A]/70 text-[#E07A7A]'
                                : 'border-[#262421] text-[#A49E95]'
                        }`}
                      >
                        {getAuctionStatusLabel(a.status)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-3 font-mono tabular-nums text-[#F5F2EC]">
                      {money(a.startingBidCents)} /{' '}
                      <span className="text-[#C7A683]">{money(a.currentBidCents)}</span>
                    </td>
                    <td className="whitespace-nowrap p-3 tabular-nums text-[#A49E95]">
                      {a.bidCount} ({a.bidderCount})
                    </td>
                    <td className="whitespace-nowrap p-3 text-[#A49E95]">{a.sellerName}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {a.status === 'pending_approval' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void handleAction(
                                  a.id,
                                  { action: 'approve', durationHours: a.durationHours },
                                  `Approved "${a.title}" — now live.`,
                                )
                              }
                              className="inline-flex h-7 items-center gap-1 bg-[#F5F2EC] px-2.5 text-[10px] font-medium text-[#0C0C0B]"
                            >
                              <Check className="h-3 w-3" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(rejectingId === a.id ? null : a.id);
                                setRejectReason('');
                              }}
                              className="inline-flex h-7 items-center gap-1 border border-[#E07A7A]/70 px-2.5 text-[10px] text-[#E07A7A]"
                            >
                              <X className="h-3 w-3" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAuction(a);
                            setEditTitle(a.title);
                            setEditCategory(a.category);
                            setEditDesc(a.description);
                            setEditReserveDollars(a.reservePriceCents ? String(Math.round(a.reservePriceCents / 100)) : '');
                          }}
                          className="inline-flex h-7 items-center gap-1 border border-[#262421] px-2 text-[10px] text-[#F5F2EC] hover:border-[#C7A683]"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        {a.status !== 'removed' && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleAction(a.id, { action: 'remove' }, `Removed "${a.title}".`)
                            }
                            aria-label={`Remove ${a.title}`}
                            className="inline-flex h-7 items-center gap-1 border border-[#262421] px-2 text-[10px] text-[#E07A7A] hover:border-[#E07A7A]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      {rejectingId === a.id && (
                        <div className="mt-2 flex gap-1.5">
                          <input
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Reason for rejection..."
                            className={`${inputClass} h-8 w-44`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void handleAction(
                                a.id,
                                { action: 'reject', rejectionReason: rejectReason.trim() },
                                `Rejected "${a.title}".`,
                              )
                            }
                            className="h-8 bg-[#E07A7A] px-2.5 text-[10px] font-medium text-[#0C0C0B]"
                          >
                            Confirm
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BIDS ACTIVITY */}
      {subTab === 'bids' && (
        <div className="overflow-x-auto border border-[#262421] bg-[#141413]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#262421] text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                <th className="p-3 font-medium">Auction ID</th>
                <th className="p-3 font-medium">Bidder</th>
                <th className="p-3 font-medium">Amount</th>
                <th className="p-3 font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262421]">
              {data.bids.map((b) => (
                <tr key={b.id}>
                  <td className="p-3 font-mono text-[#C7A683]">{b.auctionId}</td>
                  <td className="p-3 text-[#F5F2EC]">
                    {b.bidderLabel} <span className="text-[10px] text-[#A49E95]">({b.bidderId})</span>
                  </td>
                  <td className="p-3 font-mono tabular-nums text-[#F5F2EC]">{money(b.amountCents)}</td>
                  <td className="p-3 text-[#A49E95]">{new Date(b.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* WINNERS & TRANSACTIONS */}
      {subTab === 'winners' && (
        <div className="space-y-6">
          <div className="overflow-x-auto border border-[#262421] bg-[#141413]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#262421] text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                  <th className="p-3 font-medium">Lot</th>
                  <th className="p-3 font-medium">Winner</th>
                  <th className="p-3 font-medium">Winning Bid</th>
                  <th className="p-3 font-medium">Order</th>
                  <th className="p-3 font-medium">Payment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262421]">
                {data.winners.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-[#A49E95]">
                      No settled winners yet.
                    </td>
                  </tr>
                ) : (
                  data.winners.map((w) => (
                    <tr key={w.auctionId}>
                      <td className="p-3 text-[#F5F2EC]">{w.title}</td>
                      <td className="p-3 text-[#A49E95]">{w.winnerLabel || w.winnerId}</td>
                      <td className="p-3 font-mono tabular-nums text-[#C7A683]">{money(w.winningBidCents)}</td>
                      <td className="p-3 font-mono text-[#F5F2EC]">{w.orderNumber || '—'}</td>
                      <td className="p-3">
                        <select
                          aria-label={`Payment status for ${w.title}`}
                          value={w.paymentStatus}
                          onChange={(e) =>
                            void handleAction(
                              w.auctionId,
                              { paymentStatus: e.target.value as AuctionPaymentStatus },
                              `Payment status updated for "${w.title}".`,
                            )
                          }
                          className={`${inputClass} h-8`}
                        >
                          <option value="unpaid">unpaid</option>
                          <option value="pending">pending</option>
                          <option value="paid">paid</option>
                          <option value="failed">failed</option>
                          <option value="expired">expired</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {data.transactions.length > 0 && (
            <div className="border border-[#262421] bg-[#141413] p-5">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#F5F2EC]">
                <Gavel className="h-3.5 w-3.5 text-[#C7A683]" />
                <span>Auction Orders &amp; Transactions ({data.transactions.length})</span>
              </h3>
              <ul className="mt-3 divide-y divide-[#262421] text-xs">
                {data.transactions.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="text-[#F5F2EC]">
                      <strong className="font-mono text-[#C7A683]">{o.orderNumber}</strong> · {o.customerEmail}
                    </span>
                    <span className="font-mono tabular-nums text-[#F5F2EC]">
                      {money(o.totalCents)} · {o.paymentStatus} ({o.paymentRef})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* REPORTS */}
      {subTab === 'reports' && (
        <div className="space-y-3">
          {data.reports.length === 0 ? (
            <div className="border border-[#262421] bg-[#141413] p-8 text-center text-xs text-[#A49E95]">
              <Flag className="mx-auto h-5 w-5 text-[#C7A683]" strokeWidth={1.4} />
              <p className="mt-2">No reported or suspicious auction listings.</p>
            </div>
          ) : (
            data.reports.map((r) => (
              <div
                key={r.id}
                className="flex flex-col justify-between gap-4 border border-[#262421] bg-[#141413] p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="border border-[#C7A683]/60 px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] text-[#C7A683]">
                      {r.status}
                    </span>
                    <span className="font-medium text-[#F5F2EC]">{r.auctionTitle}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#A49E95]">{r.reason}</p>
                  <p className="mt-1 text-[10px] text-[#A49E95]">
                    Reported by {r.reporterEmail} · {new Date(r.createdAt).toLocaleString()}
                  </p>
                </div>
                <select
                  aria-label={`Report status for ${r.auctionTitle}`}
                  value={r.status}
                  onChange={(e) => void handleReportStatus(r.id, e.target.value as AuctionReport['status'])}
                  className={`${inputClass} h-8 shrink-0`}
                >
                  <option value="open">open</option>
                  <option value="reviewed">reviewed</option>
                  <option value="dismissed">dismissed</option>
                  <option value="resolved">resolved</option>
                </select>
              </div>
            ))
          )}
        </div>
      )}

      {/* USERS & RISK */}
      {subTab === 'users' && (
        <div className="overflow-x-auto border border-[#262421] bg-[#141413]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#262421] text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
                <th className="p-3 font-medium">Client</th>
                <th className="p-3 font-medium">Email / Phone</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262421]">
              {data.users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-[#A49E95]">
                    No registered users yet.
                  </td>
                </tr>
              ) : (
                data.users.map((u) => (
                  <tr key={u.id}>
                    <td className="p-3 font-medium text-[#F5F2EC]">{u.fullName}</td>
                    <td className="p-3 text-[#A49E95]">{u.email || u.phone || u.id}</td>
                    <td className="p-3">
                      {u.suspended ? (
                        <span className="inline-flex items-center gap-1 border border-[#E07A7A]/70 px-2 py-0.5 text-[10px] uppercase text-[#E07A7A]">
                          <Ban className="h-3 w-3" />
                          <span>Suspended</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 border border-[#C7A683]/60 px-2 py-0.5 text-[10px] uppercase text-[#C7A683]">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Active</span>
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => void handleSuspendToggle(u)}
                        className={`inline-flex h-8 items-center gap-1.5 border px-3 text-[11px] ${
                          u.suspended
                            ? 'border-[#C7A683] text-[#C7A683] hover:bg-[#1C1B19]'
                            : 'border-[#E07A7A]/70 text-[#E07A7A] hover:bg-[#1C1B19]'
                        }`}
                      >
                        <ShieldCheck className="h-3 w-3" />
                        <span>{u.suspended ? 'Reinstate' : 'Suspend user'}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
