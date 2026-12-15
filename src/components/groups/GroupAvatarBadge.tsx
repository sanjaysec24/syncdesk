import React, { useEffect, useState } from 'react';
import { Code, Cpu, FlaskConical, Layers, Lightbulb, Trophy, Users } from 'lucide-react';
import { GroupTeam } from '../../types';
import { isSafeExternalUrl } from '../../utils/groupGovernance';
import { optimizeCloudinaryImageUrl } from '../../utils/cloudinaryMedia';

interface GroupAvatarBadgeProps {
  name?: string;
  avatar?: string | null;
  category?: GroupTeam['category'];
  sizeClass?: string;
  iconClass?: string;
  roundedClass?: string;
}

const getCategoryIcon = (category?: GroupTeam['category']) => {
  switch (category) {
    case 'AICTE Idea Lab':
      return Lightbulb;
    case 'Capstone Project':
      return Cpu;
    case 'Research Cell':
      return FlaskConical;
    case 'Hackathon':
      return Trophy;
    case 'Department Club':
      return Code;
    default:
      return Layers;
  }
};

export const GroupAvatarBadge: React.FC<GroupAvatarBadgeProps> = ({
  name = 'Group',
  avatar,
  category,
  sizeClass = 'w-14 h-14',
  iconClass = 'w-6 h-6',
  roundedClass = 'rounded-2xl'
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatar]);

  const cleanAvatar = (avatar || '').trim();
  const hasValidImage = Boolean(cleanAvatar && isSafeExternalUrl(cleanAvatar) && !imgError);

  if (hasValidImage) {
    return (
      <img
        src={optimizeCloudinaryImageUrl(cleanAvatar)}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} ${roundedClass} object-cover border-2 border-white shadow-sm bg-slate-100 shrink-0`}
      />
    );
  }

  const IconComp = getCategoryIcon(category) || Users;
  return (
    <div
      aria-label={name}
      className={`${sizeClass} ${roundedClass} bg-gradient-to-br from-blue-50 to-indigo-100 text-[#2563EB] border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs`}
    >
      <IconComp className={iconClass} />
    </div>
  );
};
