import { useEffect, useRef, useState } from 'react';
import { formatAuctionCountdown } from '../lib/auctions';

interface AuctionCountdownProps {
  endTime: string;
  variant?: 'compact' | 'blocks' | 'inline';
  endedLabel?: string;
  onEnded?: () => void;
  className?: string;
}

export function AuctionCountdown({
  endTime,
  variant = 'inline',
  endedLabel = 'Auction Ended',
  onEnded,
  className = '',
}: AuctionCountdownProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const firedRef = useRef(false);

  useEffect(() => {
    firedRef.current = false;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [endTime]);

  const parts = formatAuctionCountdown(endTime, nowMs);

  useEffect(() => {
    if (parts.ended && !firedRef.current) {
      firedRef.current = true;
      onEnded?.();
    }
  }, [parts.ended, onEnded]);

  if (parts.ended) {
    return (
      <span className={`font-mono text-xs uppercase tracking-[0.06em] text-[#A49E95] ${className}`}>
        {endedLabel}
      </span>
    );
  }

  const pad = (n: number) => String(n).padStart(2, '0');

  if (variant === 'blocks') {
    const units = [
      { label: 'Days', value: pad(parts.days) },
      { label: 'Hrs', value: pad(parts.hours) },
      { label: 'Min', value: pad(parts.minutes) },
      { label: 'Sec', value: pad(parts.seconds) },
    ];
    return (
      <div
        role="timer"
        aria-live="off"
        aria-label={`Time remaining: ${parts.label}`}
        className={`grid grid-cols-4 gap-2 ${className}`}
      >
        {units.map((u) => (
          <div
            key={u.label}
            className={`border px-2 py-2.5 text-center ${
              parts.isEndingSoon
                ? 'border-[#C7A683]/70 bg-[#1C1B19]'
                : 'border-[#262421] bg-[#0C0C0B]'
            }`}
          >
            <div
              className={`font-mono text-lg font-medium tabular-nums sm:text-xl ${
                parts.isEndingSoon ? 'text-[#C7A683]' : 'text-[#F5F2EC]'
              }`}
            >
              {u.value}
            </div>
            <div className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-[#A49E95]">
              {u.label}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <span
        role="timer"
        aria-live="off"
        className={`font-mono text-[11px] tabular-nums tracking-[0.03em] ${
          parts.isEndingSoon ? 'text-[#C7A683]' : 'text-[#F5F2EC]'
        } ${className}`}
      >
        {parts.days > 0
          ? `${parts.days}d ${pad(parts.hours)}h ${pad(parts.minutes)}m ${pad(parts.seconds)}s`
          : `${pad(parts.hours)}h ${pad(parts.minutes)}m ${pad(parts.seconds)}s`}
      </span>
    );
  }

  return (
    <span
      role="timer"
      aria-live="off"
      className={`font-mono text-xs tabular-nums tracking-[0.04em] ${
        parts.isEndingSoon ? 'text-[#C7A683]' : 'text-[#F5F2EC]'
      } ${className}`}
    >
      {parts.label}
    </span>
  );
}
