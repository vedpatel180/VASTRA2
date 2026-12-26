import { useEffect, useState } from 'react';

interface ProductImageProps {
  src: string;
  alt: string;
  objectPosition?: string;
  className?: string;
  zoom?: boolean;
  priority?: boolean;
  fit?: 'cover' | 'contain';
}

export function normalizeImageSrc(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/') || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const stripped = trimmed
    .replace(/^\/?public\/images\//, '/images/')
    .replace(/^\/?src\/assets\/images\//, '/images/')
    .replace(/^images\//, '/images/');
  return stripped.startsWith('/') ? stripped : `/${stripped}`;
}

export function ProductImage({
  src,
  alt,
  objectPosition = '50% 18%',
  className = '',
  zoom = false,
  priority = false,
  fit = 'cover',
}: ProductImageProps) {
  const normalizedSrc = normalizeImageSrc(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [normalizedSrc]);

  if (failed || !normalizedSrc) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-[#1C1B19] px-4 text-center text-[#A49E95] ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="font-display text-2xl tracking-[0.22em] text-[#F5F2EC]">VASTRA</span>
        <span className="mt-2 max-w-[18ch] text-xs">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={normalizedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : 'auto'}
      onError={() => setFailed(true)}
      style={{ objectPosition }}
      className={`h-full w-full ${fit === 'contain' ? 'object-contain' : 'object-cover'} transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        zoom ? 'group-hover:scale-[1.03]' : ''
      } ${className}`}
    />
  );
}
