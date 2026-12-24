import { useState } from 'react';

interface ProductImageProps {
  src: string;
  alt: string;
  objectPosition?: string;
  className?: string;
  zoom?: boolean;
  priority?: boolean;
}

export function ProductImage({
  src,
  alt,
  objectPosition = '50% 18%',
  className = '',
  zoom = false,
  priority = false,
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-[#1E1C19] px-4 text-center text-[#A6A096] ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="font-display text-2xl tracking-[0.22em] text-[#F2EFE9]">VASTRA</span>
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
      onError={() => setFailed(true)}
      style={{ objectPosition }}
      className={`h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        zoom ? 'group-hover:scale-[1.03]' : ''
      } ${className}`}
    />
  );
}
