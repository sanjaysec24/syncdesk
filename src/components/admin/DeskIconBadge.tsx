import React, { useEffect, useState } from 'react';
import {
  Award,
  Building2,
  Code2,
  Cpu,
  FlaskConical,
  Layers,
  Lightbulb,
  Users
} from 'lucide-react';
import { DeskIconKey } from '../../types';
import { isValidDeskImageUrl } from '../../services/deskService';
import { optimizeCloudinaryImageUrl } from '../../utils/cloudinaryMedia';

export const DESK_ICON_OPTIONS: Array<{
  key: DeskIconKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'building', label: 'Workspace', icon: Building2 },
  { key: 'lightbulb', label: 'Idea Lab', icon: Lightbulb },
  { key: 'cpu', label: 'Hardware / IoT', icon: Cpu },
  { key: 'code', label: 'Software', icon: Code2 },
  { key: 'flask', label: 'Research', icon: FlaskConical },
  { key: 'users', label: 'Community', icon: Users },
  { key: 'award', label: 'Leadership', icon: Award },
  { key: 'layers', label: 'Department', icon: Layers }
];

interface DeskIconBadgeProps {
  name: string;
  avatar?: string;
  iconKey?: DeskIconKey;
  sizeClass?: string;
  iconClass?: string;
}

export const DeskIconBadge: React.FC<DeskIconBadgeProps> = ({
  name,
  avatar,
  iconKey = 'building',
  sizeClass = 'w-11 h-11',
  iconClass = 'w-5 h-5'
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatar]);

  const trimmedAvatar = (avatar || '').trim();
  const canRenderImg = Boolean(trimmedAvatar) && isValidDeskImageUrl(trimmedAvatar) && !imgFailed;

  const matchedOption = DESK_ICON_OPTIONS.find(opt => opt.key === iconKey) || DESK_ICON_OPTIONS[0];
  const FallbackIcon = matchedOption.icon;

  return (
    <div
      className={`${sizeClass} rounded-xl bg-blue-50 border border-blue-100 text-[#2563EB] overflow-hidden flex items-center justify-center shrink-0`}
    >
      {canRenderImg ? (
        <img
          src={optimizeCloudinaryImageUrl(trimmedAvatar)}
          alt={name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <FallbackIcon className={iconClass} />
      )}
    </div>
  );
};
