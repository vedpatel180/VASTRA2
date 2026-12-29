import { ArrowLeft, CheckCircle2, Clock, Flag, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AuctionCountdown } from '../components/AuctionCountdown';
import { ProductImage } from '../components/ProductImage';
import { api } from '../lib/api';
import { getBattleStatusLabel, getBattleVotePercentages } from '../lib/fashionBattle';
import type { BattleResultRecord, PublicFashionBattle } from '../types';

interface BattleArenaViewProps {
  battleId: string;
  isSignedIn: boolean;
  onBack: () => void;
  onRequireSignIn: () => void;
}

export function BattleArenaView({
  battleId,
  isSignedIn,
  onBack,
  onRequireSignIn,
}: BattleArenaViewProps) {
  const [battle, setBattle] = useState<PublicFashionBattle | null>(null);
  const [result, setResult] = useState<BattleResultRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [votingSide, setVotingSide] = useState<'A' | 'B' | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportMsg, setReportMsg] = useState('');

  const loadBattle = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const res = await api.getBattle(battleId);
      setBattle(res.battle);
      setResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load battle arena.');
    } finally {
      setLoading(false);
    }
  }, [battleId]);

  useEffect(() => {
    void loadBattle(true);
  }, [loadBattle]);

  useEffect(() => {
    let source: EventSource | null = null;
    try {
      source = new EventSource('/api/battles/stream');
      source.addEventListener('battle_updated', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as { battleId?: string };
          if (data.battleId === battleId) {
            void loadBattle(false);
          }
        } catch {
          void loadBattle(false);
        }
      });
    } catch {
      // polling fallback
    }
    const timer = window.setInterval(() => {
      void loadBattle(false);
    }, 20_000);
    return () => {
      source?.close();
      window.clearInterval(timer);
    };
  }, [battleId, loadBattle]);

  const handleVote = async (side: 'A' | 'B') => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setVotingSide(side);
    setFeedback(null);
    try {
      const res = await api.voteBattle(battleId, side);
      setBattle(res.battle);
      setFeedback({
        kind: 'ok',
        text: `Your vote for Outfit ${side} has been securely recorded. Live results are now unlocked.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not record vote.',
      });
    } finally {
      setVotingSide(null);
    }
  };

  const handleReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (!battle) return;
    try {
      await api.submitCommunityReport({
        module: 'battle',
        targetType: 'battle',
        targetId: battle.id,
        targetLabel: battle.title,
        reason: reportReason.trim(),
      });
      setReportMsg('Report submitted to VASTRA moderation.');
      setReportReason('');
      setTimeout(() => {
        setShowReport(false);
        setReportMsg('');
      }, 1500);
    } catch (err) {
      setReportMsg(err instanceof Error ? err.message : 'Unable to submit report.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-20 text-center text-sm text-[#A49E95]">
        Loading Battle Arena...
      </div>
    );
  }

  if (error || !battle) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-20 text-center">
        <p className="text-sm text-[#f3b3ac]">{error || 'Battle not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 border border-[#F5F2EC] px-5 py-2 text-xs uppercase tracking-[0.12em] text-[#F5F2EC]"
        >
          Back to Fashion Battle
        </button>
      </div>
    );
  }

  const pct = getBattleVotePercentages(battle.votesA, battle.votesB);
  const isEnded = battle.status === 'ended' || battle.status === 'completed';
  const showResults = Boolean(battle.userVotedSide || isEnded);
  const isUpcoming = battle.status === 'upcoming';

  const renderCompetitor = (side: 'A' | 'B') => {
    const entry = side === 'A' ? battle.entryA : battle.entryB;
    const votes = side === 'A' ? battle.votesA : battle.votesB;
    const sidePct = side === 'A' ? pct.pctA : pct.pctB;
    const votedThis = battle.userVotedSide === side;
    const isWinner = isEnded && battle.winnerSide === side;

    return (
      <div
        className={`flex flex-col border bg-[#141413] ${
          isWinner || votedThis ? 'border-[#C7A683]' : 'border-[#262421]'
        }`}
      >
        <div className="relative aspect-[3/4] overflow-hidden border-b border-[#262421] bg-[#0C0C0B]">
          <ProductImage
            src={entry.images[0] || ''}
            alt={entry.title}
            objectPosition={entry.objectPosition || '50% 18%'}
            priority
          />
          <div className="absolute left-3 top-3 flex items-center gap-2">
            <span className="bg-[#0C0C0B]/90 px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.1em] text-[#F5F2EC]">
              Outfit {side}
            </span>
            {isWinner && (
              <span className="inline-flex items-center gap-1 bg-[#C7A683] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.1em] text-[#0C0C0B]">
                <Trophy className="h-3 w-3" /> Winner
              </span>
            )}
          </div>
          {votedThis && (
            <div className="absolute right-3 top-3 inline-flex items-center gap-1 bg-[#0C0C0B]/90 px-2.5 py-1 text-[10px] uppercase tracking-[0.08em] text-[#C7A683]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Your Vote
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-6">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.08em] text-[#A49E95]">
            <span>{entry.category}</span>
            {entry.brand && <span>{entry.brand}</span>}
          </div>
          <h2 className="mt-2 font-display text-2xl text-[#F5F2EC]">{entry.title}</h2>
          <p className="mt-1 text-xs text-[#C7A683]">Styled by {entry.creatorName}</p>
          <p className="mt-3 text-sm leading-relaxed text-[#A49E95]">{entry.description}</p>

          {entry.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {entry.tags.map((tag) => (
                <span
                  key={tag}
                  className="border border-[#262421] bg-[#0C0C0B] px-2 py-0.5 font-mono text-[10px] text-[#A49E95]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {showResults && (
            <div className="mt-6 border-t border-[#262421] pt-4">
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-2xl text-[#F5F2EC]">{sidePct}%</span>
                <span className="text-xs text-[#A49E95]">{votes} vote(s)</span>
              </div>
              <div className="mt-2 h-2 w-full bg-[#262421]">
                <div
                  className={`h-full transition-all duration-500 ${
                    isWinner || votedThis ? 'bg-[#C7A683]' : 'bg-[#F5F2EC]/55'
                  }`}
                  style={{ width: `${sidePct}%` }}
                />
              </div>
            </div>
          )}

          <div className="mt-6">
            <button
              type="button"
              disabled={
                votingSide !== null ||
                Boolean(battle.userVotedSide) ||
                Boolean(battle.userIsParticipant) ||
                isEnded ||
                isUpcoming
              }
              onClick={() => handleVote(side)}
              className={`w-full py-3 text-xs font-medium uppercase tracking-[0.14em] transition-colors ${
                votedThis
                  ? 'border border-[#C7A683] bg-[#C7A683]/15 text-[#C7A683]'
                  : 'bg-[#F5F2EC] text-[#0C0C0B] hover:bg-[#C7A683] disabled:cursor-not-allowed disabled:bg-[#262421] disabled:text-[#A49E95]'
              }`}
            >
              {votingSide === side
                ? 'Recording vote...'
                : votedThis
                  ? `Voted for Outfit ${side}`
                  : battle.userVotedSide
                    ? 'Vote already cast'
                    : battle.userIsParticipant
                      ? 'Creators cannot self-vote'
                      : isUpcoming
                        ? 'Voting opens soon'
                        : isEnded
                          ? 'Voting Closed'
                          : `Vote for Outfit ${side}`}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#262421] pb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-[#A49E95] hover:text-[#F5F2EC]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Battles
        </button>

        <button
          type="button"
          onClick={() => setShowReport(true)}
          className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.1em] text-[#A49E95] hover:text-[#F5F2EC]"
        >
          <Flag className="h-3.5 w-3.5" />
          Report Battle
        </button>
      </div>

      {/* Arena Header */}
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px] lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] uppercase tracking-[0.12em]">
            <span className="border border-[#C7A683]/60 px-2.5 py-0.5 text-[#C7A683]">
              {getBattleStatusLabel(battle.status)}
            </span>
            <span className="text-[#A49E95]">{battle.theme}</span>
            <span className="text-[#A49E95]">· {battle.category}</span>
          </div>
          <h1 className="mt-3 font-display text-3xl text-[#F5F2EC] sm:text-5xl">{battle.title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#A49E95]">
            {battle.description}
          </p>
        </div>

        <div className="border border-[#262421] bg-[#141413] p-4">
          <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-[0.1em] text-[#A49E95]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#C7A683]" />
              {isUpcoming ? 'Starts shortly' : 'Time Remaining'}
            </span>
            <span className="font-mono text-[#F5F2EC]">{battle.totalVotes} votes</span>
          </div>
          {isUpcoming ? (
            <p className="py-2 font-mono text-sm text-[#C7A683]">
              {new Date(battle.startTime).toLocaleString()}
            </p>
          ) : (
            <AuctionCountdown
              endTime={battle.endTime}
              variant="blocks"
              endedLabel="Battle Ended"
              onEnded={() => void loadBattle(false)}
            />
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-6 border px-4 py-3 text-sm ${
            feedback.kind === 'ok'
              ? 'border-[#C7A683]/60 bg-[#1C1B19] text-[#F5F2EC]'
              : 'border-[#7c3b34] bg-[#241615] text-[#f3b3ac]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {result && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-[#C7A683]/60 bg-[#1C1B19] px-5 py-4">
          <div className="flex items-center gap-3">
            <Trophy className="h-5 w-5 text-[#C7A683]" />
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#C7A683]">Final Result</p>
              <p className="text-sm text-[#F5F2EC]">
                {result.winnerSide === 'tie'
                  ? 'This battle ended in a tie.'
                  : `Winner: ${result.winnerUsername} (Outfit ${result.winnerSide})`}
              </p>
            </div>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#F5F2EC]">
            Final Score: {result.votesA} – {result.votesB}
          </span>
        </div>
      )}

      {/* Side-by-side comparison */}
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {renderCompetitor('A')}
        {renderCompetitor('B')}
      </div>

      {!isSignedIn && !isEnded && (
        <div className="mt-8 border border-[#262421] bg-[#141413] px-5 py-4 text-center text-sm text-[#A49E95]">
          Sign in to cast your single verified vote and unlock the live vote split.{' '}
          <button
            type="button"
            onClick={onRequireSignIn}
            className="ml-1 underline text-[#C7A683] hover:text-[#F5F2EC]"
          >
            Sign in now
          </button>
        </div>
      )}

      {showReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleReport}
            className="w-full max-w-md border border-[#262421] bg-[#141413] p-6"
          >
            <h3 className="font-display text-xl text-[#F5F2EC]">Report Battle</h3>
            <p className="mt-1 text-xs text-[#A49E95]">
              Flag suspected vote manipulation, inappropriate imagery, or policy violations.
            </p>
            <textarea
              required
              minLength={6}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the concern..."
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
