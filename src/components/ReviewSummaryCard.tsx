import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AiServiceError, fetchReviewSummary } from '../lib/aiClient';
import { sanitizeReviewSummary, type ReviewSummaryResponse } from '../lib/aiGrounding';

interface ReviewSummaryCardProps {
  productId: string;
  reviewCount: number;
  averageRating: number | null;
  userId?: string | null;
}

export function ReviewSummaryCard({
  productId,
  reviewCount,
  averageRating,
  userId,
}: ReviewSummaryCardProps) {
  const [summary, setSummary] = useState<ReviewSummaryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSummary(null);
    setError('');
    setLoading(false);
  }, [productId, reviewCount]);

  if (reviewCount === 0) {
    return (
      <div className="mt-5 border border-[#262421] bg-[#141413] p-4 text-xs text-[#8C857A]">
        No published reviews yet to summarize. Summaries appear only from real client feedback.
      </div>
    );
  }

  const handleSummarize = async () => {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchReviewSummary({ productId, userId: userId ?? null });
      const clean = sanitizeReviewSummary(res, res.reviewCount, res.averageRating);
      setSummary(clean);
    } catch (err) {
      setError(
        err instanceof AiServiceError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to summarize reviews right now.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-6 border border-[#262421] bg-[#141413] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.04em] text-[#F5F2EC]">Review summary</p>
          <p className="mt-0.5 text-[11px] text-[#8C857A]">
            Distilled strictly from {reviewCount} published review{reviewCount === 1 ? '' : 's'}
            {averageRating !== null ? ` · Avg ${averageRating} / 5` : ''}
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleSummarize()}
          className="h-9 border border-[#C7A683]/70 px-3.5 text-[11px] font-medium tracking-[0.04em] text-[#F5F2EC] transition-colors hover:bg-[#1C1B19] disabled:opacity-50"
        >
          {loading ? 'Summarizing...' : summary ? 'Refresh summary' : 'Summarize reviews'}
        </button>
      </div>

      {error && (
        <div role="alert" className="mt-4 space-y-2 border border-[#E07A7A]/50 bg-[#261818] p-3 text-xs text-[#F2B8B8]">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void handleSummarize()}
            className="inline-flex items-center gap-1.5 border border-[#F2B8B8]/40 px-2.5 py-1 text-[11px] text-[#F5F2EC]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loading && (
        <p role="status" className="mt-4 text-xs text-[#A49E95]">
          Reading published client feedback for fit, fabric, and quality...
        </p>
      )}

      {!loading && summary && summary.hasReviews && (
        <div className="mt-4 space-y-4 border-t border-[#262421] pt-4 text-xs">
          {summary.overview && <p className="leading-relaxed text-[#E6E2D9]">{summary.overview}</p>}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { label: 'Fit', points: summary.fitPoints },
              { label: 'Fabric', points: summary.fabricPoints },
              { label: 'Quality', points: summary.qualityPoints },
            ].map((group) => (
              <div key={group.label}>
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#C7A683]">
                  {group.label}
                </p>
                {group.points.length === 0 ? (
                  <p className="mt-1.5 text-[11px] text-[#8C857A]">Not mentioned in current reviews.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1 text-[#A49E95]">
                    {group.points.map((pt) => (
                      <li key={pt} className="leading-relaxed">
                        · {pt}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <p className="text-[10px] text-[#8C857A]">
            Based on {summary.reviewCount} real review{summary.reviewCount === 1 ? '' : 's'}
            {summary.cached ? ' · Cached summary' : ''}
            {typeof summary.remainingQuota === 'number' && typeof summary.dailyLimit === 'number'
              ? ` · ${summary.remainingQuota}/${summary.dailyLimit} summaries left today`
              : ''}
          </p>
        </div>
      )}
    </div>
  );
}
