import { Award, Clock, Flame, Plus, Search, Trophy, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AuctionCountdown } from '../components/AuctionCountdown';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import {
  BATTLE_CATEGORIES,
  BATTLE_THEMES,
  getBattleStatusLabel,
  getBattleVotePercentages,
} from '../lib/fashionBattle';
import type {
  BattleEntry,
  BattleLeaderboardEntry,
  BattleResultRecord,
  PublicFashionBattle,
} from '../types';

const STUDIO_PRESETS = [
  { label: 'Cashmere Overcoat', url: '/images/product_cashmere_overcoat_1798097181092.jpg' },
  { label: 'Ivory Trench', url: '/images/product_lina_ivory_trench.jpg' },
  { label: 'Obsidian Dress', url: '/images/product_obsidian_dress_1798268976934.jpg' },
  { label: 'Charcoal Blazer', url: '/images/product_charcoal_blazer_1798268978307.jpg' },
  { label: 'Champagne Slip', url: '/images/product_champagne_dress_1798097181885.jpg' },
  { label: 'Silk Shirt', url: '/images/product_ivory_silk_shirt_1798097181511.jpg' },
];

interface FashionBattleViewProps {
  onOpenBattle: (battleId: string) => void;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
}

export function FashionBattleView({
  onOpenBattle,
  isSignedIn,
  onRequireSignIn,
}: FashionBattleViewProps) {
  const [activeSection, setActiveSection] = useState<'battles' | 'leaderboard'>('battles');
  const [battles, setBattles] = useState<PublicFashionBattle[]>([]);
  const [featured, setFeatured] = useState<PublicFashionBattle[]>([]);
  const [upcoming, setUpcoming] = useState<PublicFashionBattle[]>([]);
  const [endingSoon, setEndingSoon] = useState<PublicFashionBattle[]>([]);
  const [previousWinners, setPreviousWinners] = useState<BattleResultRecord[]>([]);
  const [weeklyChampions, setWeeklyChampions] = useState<BattleLeaderboardEntry[]>([]);
  const [trendingOutfits, setTrendingOutfits] = useState<
    Array<{ entry: BattleEntry; battleId: string; battleTitle: string }>
  >([]);

  const [category, setCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Leaderboard state
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'all_time'>('weekly');
  const [leaderboard, setLeaderboard] = useState<BattleLeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  // Submission modal state
  const [showSubmit, setShowSubmit] = useState(false);
  const [subTitle, setSubTitle] = useState('');
  const [subDesc, setSubDesc] = useState('');
  const [subCategory, setSubCategory] = useState<string>(BATTLE_CATEGORIES[0]);
  const [subTheme, setSubTheme] = useState<string>(BATTLE_THEMES[0]);
  const [subBrand, setSubBrand] = useState('');
  const [subTags, setSubTags] = useState('');
  const [subImage, setSubImage] = useState(STUDIO_PRESETS[0].url);
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadBattles = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const res = await api.getBattles({ category, status: statusFilter, query: search });
      setBattles(res.battles);
      setFeatured(res.featured);
      setUpcoming(res.upcoming);
      setEndingSoon(res.endingSoon);
      setPreviousWinners(res.previousWinners);
      setWeeklyChampions(res.weeklyChampions);
      setTrendingOutfits(res.trendingOutfits);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fashion battles.');
    } finally {
      setLoading(false);
    }
  }, [category, statusFilter, search]);

  const loadLeaderboard = useCallback(async (nextPeriod: 'daily' | 'weekly' | 'monthly' | 'all_time') => {
    setLbLoading(true);
    try {
      const res = await api.getBattleLeaderboard(nextPeriod);
      setLeaderboard(res.leaderboard);
    } catch {
      // silent fallback
    } finally {
      setLbLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBattles(true);
  }, [loadBattles]);

  useEffect(() => {
    if (activeSection === 'leaderboard') {
      void loadLeaderboard(period);
    }
  }, [activeSection, period, loadLeaderboard]);

  // Real-time SSE updates for live vote counts
  useEffect(() => {
    let source: EventSource | null = null;
    try {
      source = new EventSource('/api/battles/stream');
      source.addEventListener('battle_updated', () => {
        void loadBattles(false);
      });
      source.addEventListener('battle_created', () => {
        void loadBattles(false);
      });
    } catch {
      // Fallback polling below
    }
    const timer = window.setInterval(() => {
      void loadBattles(false);
    }, 30_000);
    return () => {
      source?.close();
      window.clearInterval(timer);
    };
  }, [loadBattles]);

  const handleOpenSubmit = () => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setSubmitMsg(null);
    setShowSubmit(true);
  };

  const handleFileUpload = (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setSubmitMsg({ kind: 'err', text: 'Upload a JPEG, PNG, or WebP image.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 960;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setSubImage(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitEntry = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitMsg(null);
    try {
      await api.submitBattleEntry({
        title: subTitle.trim(),
        description: subDesc.trim(),
        category: subCategory,
        brand: subBrand.trim() || undefined,
        theme: subTheme,
        tags: subTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        images: [subImage.trim()],
      });
      setSubmitMsg({
        kind: 'ok',
        text: 'Outfit submitted for administrator approval. Track status in your Account → Fashion Battle tab.',
      });
      setSubTitle('');
      setSubDesc('');
      setSubBrand('');
      setSubTags('');
    } catch (err) {
      setSubmitMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit outfit.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const renderBattleCard = (battle: PublicFashionBattle) => {
    const pct = getBattleVotePercentages(battle.votesA, battle.votesB);
    const isEnded = battle.status === 'ended' || battle.status === 'completed';
    return (
      <article
        key={battle.id}
        className="group flex flex-col border border-[#262421] bg-[#141413] transition-colors hover:border-[#C7A683]/60"
      >
        <div className="relative grid grid-cols-2 border-b border-[#262421] bg-[#0C0C0B]">
          <div className="relative aspect-[3/4] overflow-hidden border-r border-[#262421]">
            <ProductImage
              src={battle.entryA.images[0] || ''}
              alt={battle.entryA.title}
              objectPosition={battle.entryA.objectPosition || '50% 18%'}
              zoom
            />
            <span className="absolute bottom-2 left-2 bg-[#0C0C0B]/85 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#F5F2EC]">
              Look A
            </span>
          </div>
          <div className="relative aspect-[3/4] overflow-hidden">
            <ProductImage
              src={battle.entryB.images[0] || ''}
              alt={battle.entryB.title}
              objectPosition={battle.entryB.objectPosition || '50% 18%'}
              zoom
            />
            <span className="absolute bottom-2 right-2 bg-[#0C0C0B]/85 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#F5F2EC]">
              Look B
            </span>
          </div>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="border border-[#C7A683]/70 bg-[#0C0C0B]/90 px-2.5 py-1 font-display text-xs tracking-[0.18em] text-[#C7A683]">
              VS
            </span>
          </div>
          <div className="absolute left-2 top-2 bg-[#0C0C0B]/90 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#C7A683]">
            {getBattleStatusLabel(battle.status)}
          </div>
        </div>

        <div className="flex flex-1 flex-col p-5">
          <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.08em] text-[#A49E95]">
            <span>{battle.theme}</span>
            <span>{battle.category}</span>
          </div>
          <h3 className="mt-2 font-display text-xl leading-tight text-[#F5F2EC]">{battle.title}</h3>
          <p className="mt-1.5 text-xs text-[#A49E95]">
            {battle.entryA.creatorName} <span className="text-[#C7A683]">vs</span> {battle.entryB.creatorName}
          </p>

          <div className="mt-4">
            <div className="flex justify-between font-mono text-[11px] tabular-nums text-[#F5F2EC]">
              <span>{battle.totalVotes} votes</span>
              {battle.userVotedSide || isEnded ? (
                <span className="text-[#C7A683]">
                  {pct.pctA}% / {pct.pctB}%
                </span>
              ) : (
                <span className="text-[#A49E95]">Vote to reveal split</span>
              )}
            </div>
            {(battle.userVotedSide || isEnded) && (
              <div className="mt-1.5 flex h-1 w-full overflow-hidden bg-[#262421]">
                <div className="h-full bg-[#C7A683]" style={{ width: `${pct.pctA}%` }} />
                <div className="h-full bg-[#F5F2EC]/40" style={{ width: `${pct.pctB}%` }} />
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[#262421] pt-3">
            <div className="flex items-center gap-1.5 text-xs text-[#A49E95]">
              <Clock className="h-3.5 w-3.5 text-[#C7A683]" />
              {battle.status === 'upcoming' ? (
                <span className="font-mono text-[11px]">Opens soon</span>
              ) : (
                <AuctionCountdown
                  endTime={battle.endTime}
                  variant="compact"
                  endedLabel="Battle Ended"
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => onOpenBattle(battle.id)}
              className="border border-[#F5F2EC] px-3.5 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#F5F2EC] transition-colors hover:bg-[#F5F2EC] hover:text-[#0C0C0B]"
            >
              View Battle
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      {/* Header */}
      <div className="flex flex-col gap-6 border-b border-[#262421] pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#C7A683]">
            VASTRA Editorial Arena
          </p>
          <h1 className="mt-2 font-display text-4xl font-normal tracking-tight text-[#F5F2EC] sm:text-5xl">
            Fashion Battle
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#A49E95]">
            Head-to-head styling duels curated from our community. Cast one verified vote per battle,
            climb the seasonal leaderboard, and earn exclusive atelier rewards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex border border-[#262421] bg-[#141413]">
            <button
              type="button"
              onClick={() => setActiveSection('battles')}
              className={`px-4 py-2.5 text-xs uppercase tracking-[0.12em] transition-colors ${
                activeSection === 'battles'
                  ? 'bg-[#F5F2EC] text-[#0C0C0B]'
                  : 'text-[#A49E95] hover:text-[#F5F2EC]'
              }`}
            >
              Battles
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('leaderboard')}
              className={`px-4 py-2.5 text-xs uppercase tracking-[0.12em] transition-colors ${
                activeSection === 'leaderboard'
                  ? 'bg-[#F5F2EC] text-[#0C0C0B]'
                  : 'text-[#A49E95] hover:text-[#F5F2EC]'
              }`}
            >
              Leaderboard
            </button>
          </div>
          <button
            type="button"
            onClick={handleOpenSubmit}
            className="inline-flex items-center gap-2 bg-[#C7A683] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#0C0C0B] transition-colors hover:bg-[#d8bc9d]"
          >
            <Plus className="h-3.5 w-3.5" />
            Submit Outfit
          </button>
        </div>
      </div>

      {activeSection === 'leaderboard' ? (
        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#262421] pb-5">
            <div>
              <h2 className="font-display text-2xl text-[#F5F2EC]">Stylist Rankings & Rewards</h2>
              <p className="mt-1 text-xs text-[#A49E95]">
                Verified wins, votes received, and reward points issued by VASTRA moderation.
              </p>
            </div>
            <div className="flex border border-[#262421] bg-[#141413]">
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' },
                  { id: 'all_time', label: 'All-time' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPeriod(tab.id)}
                  className={`px-3.5 py-2 text-[11px] uppercase tracking-[0.1em] transition-colors ${
                    period === tab.id
                      ? 'bg-[#F5F2EC] text-[#0C0C0B]'
                      : 'text-[#A49E95] hover:text-[#F5F2EC]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {lbLoading ? (
            <div className="py-16 text-center text-sm text-[#A49E95]">Loading rankings...</div>
          ) : leaderboard.length === 0 ? (
            <div className="border border-[#262421] bg-[#141413] py-16 text-center text-sm text-[#A49E95]">
              No battle activity recorded for this period yet.
            </div>
          ) : (
            <div className="mt-6 overflow-x-auto border border-[#262421] bg-[#141413]">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-[#262421] bg-[#0C0C0B] text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                  <tr>
                    <th className="px-5 py-3.5">Rank</th>
                    <th className="px-5 py-3.5">Stylist</th>
                    <th className="px-5 py-3.5 text-right">Wins</th>
                    <th className="px-5 py-3.5 text-right">Votes</th>
                    <th className="px-5 py-3.5 text-right">Points</th>
                    <th className="px-5 py-3.5">Badges</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262421]">
                  {leaderboard.map((row) => (
                    <tr key={row.userId} className="hover:bg-[#1C1B19]/60">
                      <td className="px-5 py-4 font-mono tabular-nums text-[#C7A683]">#{row.rank}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 items-center justify-center border border-[#262421] bg-[#0C0C0B] font-mono text-xs text-[#F5F2EC]">
                            {row.avatarInitials}
                          </span>
                          <span className="font-medium text-[#F5F2EC]">{row.username}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right font-mono tabular-nums text-[#F5F2EC]">
                        {row.totalWins}
                      </td>
                      <td className="px-5 py-4 text-right font-mono tabular-nums text-[#F5F2EC]">
                        {row.totalVotesReceived}
                      </td>
                      <td className="px-5 py-4 text-right font-mono tabular-nums text-[#C7A683]">
                        {row.rewardPoints}
                      </td>
                      <td className="px-5 py-4">
                        {row.badges.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {row.badges.map((badge) => (
                              <span
                                key={badge}
                                className="inline-flex items-center gap-1 border border-[#C7A683]/40 bg-[#0C0C0B] px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] text-[#C7A683]"
                              >
                                <Award className="h-3 w-3" />
                                {badge}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-[#A49E95]">Contender</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="mt-8 grid gap-3 border border-[#262421] bg-[#141413] p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="relative flex items-center sm:col-span-2">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#A49E95]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search battle title, theme, or stylist..."
                className="w-full border border-[#262421] bg-[#0C0C0B] py-2.5 pl-9 pr-3 text-sm text-[#F5F2EC] placeholder:text-[#A49E95]/70 focus:border-[#C7A683] focus:outline-none"
              />
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="border border-[#262421] bg-[#0C0C0B] px-3 py-2.5 text-sm text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
            >
              <option value="all">All Categories</option>
              {BATTLE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-[#262421] bg-[#0C0C0B] px-3 py-2.5 text-sm text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="live">Live Battles</option>
              <option value="ending_soon">Ending Soon</option>
              <option value="upcoming">Upcoming</option>
              <option value="ended">Previous / Ended</option>
            </select>
          </div>

          {error && (
            <div className="mt-6 border border-[#7c3b34] bg-[#241615] px-4 py-3 text-sm text-[#f3b3ac]">
              {error}
            </div>
          )}

          {/* Featured Battles */}
          {featured.length > 0 && category === 'all' && statusFilter === 'all' && !search.trim() && (
            <section className="mt-10">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-display text-2xl text-[#F5F2EC]">Featured Battles</h2>
                <span className="text-[11px] uppercase tracking-[0.12em] text-[#C7A683]">
                  Live voting open
                </span>
              </div>
              <div className="grid gap-6 md:grid-cols-2">{featured.map(renderBattleCard)}</div>
            </section>
          )}

          {/* Ending Soon */}
          {endingSoon.length > 0 && category === 'all' && statusFilter === 'all' && !search.trim() && (
            <section className="mt-12 border-t border-[#262421] pt-10">
              <div className="mb-5 flex items-center gap-2">
                <Flame className="h-4 w-4 text-[#C7A683]" />
                <h2 className="font-display text-2xl text-[#F5F2EC]">Ending Soon</h2>
              </div>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {endingSoon.map(renderBattleCard)}
              </div>
            </section>
          )}

          {/* Filtered / Live Catalog */}
          <section className="mt-12 border-t border-[#262421] pt-10">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-2xl text-[#F5F2EC]">
                {statusFilter === 'all' && category === 'all' && !search.trim()
                  ? 'All Battles'
                  : 'Filtered Battles'}
              </h2>
              <span className="font-mono text-xs text-[#A49E95]">{battles.length} match(es)</span>
            </div>
            {loading ? (
              <div className="py-16 text-center text-sm text-[#A49E95]">Loading battles...</div>
            ) : battles.length === 0 ? (
              <div className="border border-[#262421] bg-[#141413] py-16 text-center text-sm text-[#A49E95]">
                No battles match your current filters.
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {battles.map(renderBattleCard)}
              </div>
            )}
          </section>

          {/* Upcoming Battles */}
          {upcoming.length > 0 && (
            <section className="mt-12 border-t border-[#262421] pt-10">
              <h2 className="mb-5 font-display text-2xl text-[#F5F2EC]">Upcoming Battles</h2>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {upcoming.map(renderBattleCard)}
              </div>
            </section>
          )}

          {/* Trending Outfits */}
          {trendingOutfits.length > 0 && (
            <section className="mt-12 border-t border-[#262421] pt-10">
              <h2 className="mb-5 font-display text-2xl text-[#F5F2EC]">Trending Outfits</h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {trendingOutfits.map(({ entry, battleId }) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onOpenBattle(battleId)}
                    className="group border border-[#262421] bg-[#141413] text-left transition-colors hover:border-[#C7A683]/60"
                  >
                    <div className="aspect-[3/4] overflow-hidden bg-[#0C0C0B]">
                      <ProductImage
                        src={entry.images[0] || ''}
                        alt={entry.title}
                        objectPosition={entry.objectPosition || '50% 18%'}
                        zoom
                      />
                    </div>
                    <div className="p-3">
                      <p className="truncate text-xs font-medium text-[#F5F2EC]">{entry.title}</p>
                      <p className="mt-0.5 truncate text-[11px] text-[#A49E95]">{entry.creatorName}</p>
                      <p className="mt-1 font-mono text-[11px] text-[#C7A683]">
                        {entry.votesReceived} votes
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Weekly Champions & Previous Winners */}
          <section className="mt-12 grid gap-8 border-t border-[#262421] pt-10 lg:grid-cols-2">
            <div>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-display text-2xl text-[#F5F2EC]">Weekly Champions</h2>
                <button
                  type="button"
                  onClick={() => setActiveSection('leaderboard')}
                  className="text-xs uppercase tracking-[0.1em] text-[#C7A683] hover:underline"
                >
                  Full leaderboard
                </button>
              </div>
              <div className="divide-y divide-[#262421] border border-[#262421] bg-[#141413]">
                {weeklyChampions.map((champ) => (
                  <div key={champ.userId} className="flex items-center justify-between gap-4 px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-[#C7A683]">#{champ.rank}</span>
                      <span className="flex h-9 w-9 items-center justify-center border border-[#262421] bg-[#0C0C0B] font-mono text-xs text-[#F5F2EC]">
                        {champ.avatarInitials}
                      </span>
                      <div>
                        <p className="text-sm font-medium text-[#F5F2EC]">{champ.username}</p>
                        <p className="text-[11px] text-[#A49E95]">
                          {champ.totalWins} win(s) · {champ.totalVotesReceived} votes
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-[#C7A683]">{champ.rewardPoints} pts</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="mb-5 font-display text-2xl text-[#F5F2EC]">Previous Winners</h2>
              <div className="divide-y divide-[#262421] border border-[#262421] bg-[#141413]">
                {previousWinners.length === 0 ? (
                  <p className="px-5 py-8 text-sm text-[#A49E95]">No finalized battles yet.</p>
                ) : (
                  previousWinners.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => onOpenBattle(res.battleId)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#1C1B19]"
                    >
                      <div className="flex items-center gap-3">
                        <Trophy className="h-4 w-4 shrink-0 text-[#C7A683]" />
                        <div>
                          <p className="text-sm font-medium text-[#F5F2EC]">{res.battleTitle}</p>
                          <p className="text-[11px] text-[#A49E95]">
                            Winner: {res.winnerUsername} · {res.theme}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs tabular-nums text-[#A49E95]">
                        {res.votesA}–{res.votesB}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </section>
        </>
      )}

      {/* Submit Outfit Modal */}
      {showSubmit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Submit outfit for Fashion Battle"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border border-[#262421] bg-[#141413] p-6">
            <div className="flex items-start justify-between border-b border-[#262421] pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#C7A683]">
                  Enter Competition
                </p>
                <h2 className="mt-1 font-display text-2xl text-[#F5F2EC]">Submit Your Outfit</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmit(false)}
                className="p-1 text-[#A49E95] hover:text-[#F5F2EC]"
                aria-label="Close submission dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitEntry} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                  Outfit Title *
                </label>
                <input
                  required
                  value={subTitle}
                  onChange={(e) => setSubTitle(e.target.value)}
                  placeholder="e.g., Sculpted Ivory Trench Study"
                  className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2.5 text-sm text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Category *
                  </label>
                  <select
                    value={subCategory}
                    onChange={(e) => setSubCategory(e.target.value)}
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2.5 text-sm text-[#F5F2EC]"
                  >
                    {BATTLE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Competition Theme *
                  </label>
                  <select
                    value={subTheme}
                    onChange={(e) => setSubTheme(e.target.value)}
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2.5 text-sm text-[#F5F2EC]"
                  >
                    {BATTLE_THEMES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Brand (optional)
                  </label>
                  <input
                    value={subBrand}
                    onChange={(e) => setSubBrand(e.target.value)}
                    placeholder="e.g., VASTRA Atelier"
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2.5 text-sm text-[#F5F2EC]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                    Tags (comma separated)
                  </label>
                  <input
                    value={subTags}
                    onChange={(e) => setSubTags(e.target.value)}
                    placeholder="monochrome, wool, evening"
                    className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2.5 text-sm text-[#F5F2EC]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                  Outfit Description *
                </label>
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  value={subDesc}
                  onChange={(e) => setSubDesc(e.target.value)}
                  placeholder="Describe silhouettes, layering, textures, and styling rationale..."
                  className="w-full border border-[#262421] bg-[#0C0C0B] px-3 py-2.5 text-sm text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-2 block text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
                  Outfit Image (Studio Preset or Upload)
                </label>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {STUDIO_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setSubImage(preset.url)}
                      className={`overflow-hidden border ${
                        subImage === preset.url ? 'border-[#C7A683]' : 'border-[#262421]'
                      }`}
                    >
                      <div className="aspect-[3/4]">
                        <ProductImage src={preset.url} alt={preset.label} />
                      </div>
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC] hover:border-[#C7A683]">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0])}
                    />
                  </label>
                  <input
                    value={subImage.startsWith('data:') ? '' : subImage}
                    onChange={(e) => setSubImage(e.target.value)}
                    placeholder="Or paste https:// image URL"
                    className="flex-1 border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-xs text-[#F5F2EC]"
                  />
                </div>
              </div>

              {submitMsg && (
                <div
                  className={`border px-3.5 py-2.5 text-xs ${
                    submitMsg.kind === 'ok'
                      ? 'border-[#C7A683]/60 bg-[#1C1B19] text-[#F5F2EC]'
                      : 'border-[#7c3b34] bg-[#241615] text-[#f3b3ac]'
                  }`}
                >
                  {submitMsg.text}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-[#262421] pt-4">
                <button
                  type="button"
                  onClick={() => setShowSubmit(false)}
                  className="border border-[#262421] px-4 py-2 text-xs uppercase tracking-[0.1em] text-[#A49E95] hover:text-[#F5F2EC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-[#C7A683] px-5 py-2 text-xs font-medium uppercase tracking-[0.12em] text-[#0C0C0B] disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
