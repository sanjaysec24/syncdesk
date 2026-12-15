import React, { useEffect, useState } from 'react';
import { isSafeImageUrl, optimizeCloudinaryImageUrl } from '../../utils/cloudinaryMedia';

interface CoverBannerProps {
  src?: string | null;
  alt: string;
  heightClass?: string;
  className?: string;
  showDefaultWhenEmpty?: boolean;
  priority?: boolean;
  children?: React.ReactNode;
}

export const CoverBanner: React.FC<CoverBannerProps> = ({
  src,
  alt,
  heightClass = 'h-24',
  className = '',
  showDefaultWhenEmpty = false,
  priority = false,
  children
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const cleanSrc = optimizeCloudinaryImageUrl(src);
  const hasValidImg = Boolean(cleanSrc && isSafeImageUrl(cleanSrc) && !imgFailed);

  useEffect(() => {
    setImgFailed(false);
  }, [cleanSrc]);

  if (!hasValidImg && !showDefaultWhenEmpty) {
    return null;
  }

  return (
    <div
      className={`relative w-full overflow-hidden bg-gradient-to-r from-[#14264B] via-[#1E3A8A] to-[#2563EB] ${heightClass} ${className}`}
    >
      {hasValidImg ? (
        <img
          src={cleanSrc}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <svg
          className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
          viewBox="0 0 1200 320"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <pattern id="syncdesk-banner-grid" width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M 48 0 L 0 0 0 48" fill="none" stroke="white" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="1200" height="320" fill="url(#syncdesk-banner-grid)" />
          <circle cx="980" cy="60" r="180" fill="white" fillOpacity="0.16" />
          <circle cx="180" cy="270" r="140" fill="white" fillOpacity="0.12" />
        </svg>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-transparent pointer-events-none" />
      {children}
    </div>
  );
};
