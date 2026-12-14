import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Crown,
  FolderGit2,
  Megaphone,
  RefreshCw,
  Settings,
  Shield,
  Users
} from 'lucide-react';
import { GroupActivityItem, GroupTeam } from '../../types';
import { groupService } from '../../services/groupService';
import { useUserProfilesMap } from '../../hooks/useUserProfilesMap';
import { resolveNameByUid } from '../../utils/userDisplayName';
import { UserAvatar } from '../common/UserAvatar';

interface GroupActivityTabProps {
  group: GroupTeam;
  isGroupMember: boolean;
}

const getCategoryBadge = (category: GroupActivityItem['category']) => {
  switch (category) {
    case 'member':
      return { icon: Users, style: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'leadership':
      return { icon: Crown, style: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'project':
      return { icon: FolderGit2, style: 'bg-purple-50 text-purple-700 border-purple-200' };
    case 'announcement':
      return { icon: Megaphone, style: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'governance':
      return { icon: Shield, style: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    default:
      return { icon: Settings, style: 'bg-slate-100 text-slate-700 border-slate-200' };
  }
};

export const GroupActivityTab: React.FC<GroupActivityTabProps> = ({ group, isGroupMember }) => {
  const [items, setItems] = useState<GroupActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);

  const actorUids = useMemo(
    () => items.flatMap(item => [item.actorUid, item.targetUid]),
    [items]
  );
  const profilesMap = useUserProfilesMap(actorUids);

  useEffect(() => {
    if (!group.id || !isGroupMember) {
      setItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const unsub = groupService.subscribeToGroupActivity(
      group.id,
      list => {
        setItems(list);
        setLoading(false);
      },
      err => {
        setError(err?.message || 'Unable to load group activity.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [group.id, isGroupMember, retryNonce]);

  return (
    <div className="bg-white rounded-[24px] p-5 sm:p-8 shadow-sm border border-slate-200/80 space-y-6">
      <div>
        <h3 className="text-lg font-black text-[#101B45]">Group Activity Feed</h3>
        <p className="text-xs text-slate-500 font-medium">
          Genuine audit timeline of membership changes, leadership transfers, shared projects, and updates.
        </p>
      </div>

      {!isGroupMember ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-2">
          <Activity className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            Join this group to view its workspace activity feed.
          </p>
        </div>
      ) : loading ? (
        <div className="space-y-3">
          <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
          <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
        </div>
      ) : error ? (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setRetryNonce(n => n + 1)}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="p-10 rounded-2xl bg-slate-50 border border-slate-200/70 text-center space-y-2">
          <Activity className="w-9 h-9 text-slate-400 mx-auto" />
          <h4 className="text-sm font-extrabold text-slate-800">No recorded events yet</h4>
          <p className="text-xs text-slate-500">
            Member updates, project shares, announcements, and leadership changes appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map(item => {
            const { icon: CatIcon, style } = getCategoryBadge(item.category);
            const actorDisplayName = resolveNameByUid(
              item.actorUid,
              profilesMap,
              item.actorName,
              'User'
            );
            return (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/70 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <UserAvatar
                    src={item.actorAvatar}
                    name={actorDisplayName}
                    className="w-9 h-9 shrink-0"
                    roundedClassName="rounded-xl"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${style}`}
                      >
                        <CatIcon className="w-3 h-3" />
                        <span>{item.action}</span>
                      </span>
                      <span className="text-[11px] text-slate-500 font-semibold">
                        by {actorDisplayName}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 font-medium">{item.detail}</p>
                  </div>
                </div>

                <span className="text-[11px] text-slate-400 font-semibold shrink-0 whitespace-nowrap">
                  {item.createdAt
                    ? new Date(item.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })
                    : ''}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
