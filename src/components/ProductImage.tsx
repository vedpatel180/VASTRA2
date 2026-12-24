import { useState } from 'react';

interface ProductImageProps {
  src: string;
  alt: string;
  objectPosition?: string;
  className?: string;
  zoom?: boolean;
  priority?: boolean;
  fit?: 'cover' | 'contain';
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
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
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
      src={src}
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
