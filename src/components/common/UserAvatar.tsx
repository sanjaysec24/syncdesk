import React, { useEffect, useState } from 'react';
import { User as UserIcon } from 'lucide-react';
import { optimizeCloudinaryImageUrl } from '../../utils/cloudinaryMedia';

const LEGACY_PLACEHOLDER_AVATAR_ID = 'photo-1535713875002-d1d0cf377fde';

export const hasCustomAvatarUrl = (url?: string | null): boolean => {
  if (!url || !url.trim()) return false;
  if (url.includes(LEGACY_PLACEHOLDER_AVATAR_ID)) return false;
  return true;
};

interface UserAvatarProps {
  src?: string | null;
  name?: string;
  className?: string;
  iconClassName?: string;
  roundedClassName?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name = 'User',
  className = 'w-10 h-10',
  iconClassName = 'w-5 h-5',
  roundedClassName = 'rounded-full'
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const showImage = hasCustomAvatarUrl(src) && !imgError;

  if (showImage) {
    return (
      <img
        src={optimizeCloudinaryImageUrl(src)}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${className} ${roundedClassName} object-cover bg-slate-100`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${className} ${roundedClassName} bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0`}
    >
      <UserIcon className={iconClassName} />
    </div>
  );
};
