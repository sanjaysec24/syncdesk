import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Crown,
  ExternalLink,
  MessageCircle,
  Phone,
  Search,
  UserMinus,
  UserPlus,
  Users
} from 'lucide-react';
import { GroupTeam } from '../../types';
import { GroupEvaluatedMember } from '../../utils/groupAvailability';
import { buildMemberProfilePath } from '../../utils/memberProfile';
import { GroupActor, groupService } from '../../services/groupService';
import { useUserProfilesMap } from '../../hooks/useUserProfilesMap';
import { resolveNameByUid } from '../../utils/userDisplayName';
import { UserAvatar } from '../common/UserAvatar';

interface GroupMembersTabProps {
  group: GroupTeam;
  deskId: string;
  evaluatedMembers: GroupEvaluatedMember[];
  canManage: boolean;
  canInvite: boolean;
  isGroupActive: boolean;
  actor: GroupActor;
  onOpenAddMembers: () => void;
  onStatusBanner: (banner: { type: 'success' | 'error'; text: string }) => void;
}

export const GroupMembersTab: React.FC<GroupMembersTabProps> = ({
  group,
  deskId,
  evaluatedMembers,
  canManage,
  canInvite,
  isGroupActive,
  actor,
  onOpenAddMembers,
  onStatusBanner
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);

  const memberUids = useMemo(
    () => evaluatedMembers.map(m => m.uid),
    [evaluatedMembers]
  );
  const profilesMap = useUserProfilesMap(memberUids);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...evaluatedMembers]
      .sort((a, b) => {
        if (a.uid === group.leaderId) return -1;
        if (b.uid === group.leaderId) return 1;
        return resolveNameByUid(a.uid, profilesMap, a.name, 'User').localeCompare(
          resolveNameByUid(b.uid, profilesMap, b.name, 'User')
        );
      })
      .filter(
        m =>
          !q ||
          resolveNameByUid(m.uid, profilesMap, m.name, 'User').toLowerCase().includes(q) ||
          m.department.toLowerCase().includes(q) ||
          (m.regNumber || '').toLowerCase().includes(q) ||
          (m.employeeId || '').toLowerCase().includes(q)
      );
  }, [evaluatedMembers, group.leaderId, search, profilesMap]);

  const handleRemoveMember = async (member: GroupEvaluatedMember, displayName: string) => {
    if (removingUid) return;
    setRemovingUid(member.uid);
    try {
      await groupService.removeMemberFromGroup({
        groupId: group.id,
        targetUid: member.uid,
        targetName: displayName,
        actor
      });
      setConfirmRemoveUid(null);
      onStatusBanner({
        type: 'success',
        text: `Removed ${displayName} from ${group.name}. Their parent Desk membership remains unchanged.`
      });
    } catch (err: any) {
      onStatusBanner({
        type: 'error',
        text: err?.message || 'Unable to remove member from this group.'
      });
    } finally {
      setRemovingUid(null);
    }
  };

  return (
    <div className="bg-white rounded-[24px] p-5 sm:p-8 shadow-sm border border-slate-200/80 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-black text-[#101B45]">
            Team Members ({evaluatedMembers.length})
          </h3>
          <p className="text-xs text-slate-500 font-medium">
            Active collaborators inside this group. Only members of the parent Desk can be added.
          </p>
        </div>

        {canInvite && isGroupActive && (
          <button
            type="button"
            onClick={onOpenAddMembers}
            className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs shadow-md shadow-blue-500/20 inline-flex items-center gap-2 cursor-pointer self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Desk Members</span>
          </button>
        )}
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search team members by name, department, or ID..."
          className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-10 pr-4 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
      </div>

      {filteredMembers.length === 0 ? (
        <div className="py-10 text-center space-y-2 rounded-2xl bg-slate-50 border border-slate-100">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            {search.trim() ? 'No matching team members found.' : 'No members in this group yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMembers.map(member => {
            const isLeader = member.uid === group.leaderId;
            const isConfirmingRemove = confirmRemoveUid === member.uid;
            const idTag =
              member.role === 'faculty'
                ? member.employeeId
                  ? `Faculty ID: ${member.employeeId}`
                  : null
                : member.regNumber
                ? `Reg No: ${member.regNumber}`
                : null;

            const badgeClass =
              member.category === 'free'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : member.category === 'busy'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-slate-100 text-slate-600 border-slate-200';

            const badgeLabel =
              member.category === 'free'
                ? 'Free'
                : member.category === 'busy'
                ? 'Busy'
                : 'Away';

            const memberName = resolveNameByUid(member.uid, profilesMap, member.name, 'User');

            const profilePath = buildMemberProfilePath(member.uid, {
              deskId,
              groupId: group.id,
              from: location.pathname
            });

            return (
              <div
                key={member.uid}
                className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => navigate(profilePath)}
                      aria-label={`View profile of ${memberName}`}
                      className="shrink-0 rounded-xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <UserAvatar
                        src={member.avatar}
                        name={memberName}
                        className="w-12 h-12 shrink-0 hover:opacity-90 transition-opacity"
                        roundedClassName="rounded-xl"
                      />
                    </button>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(profilePath)}
                          className="text-sm font-extrabold text-slate-900 hover:text-[#2563EB] truncate cursor-pointer transition-colors text-left"
                        >
                          {memberName}
                        </button>
                        {isLeader && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-extrabold">
                            <Crown className="w-3 h-3" />
                            <span>Group Leader</span>
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100 text-[10px] font-extrabold uppercase">
                          {member.role}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${badgeClass}`}>
                          {badgeLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 font-medium truncate">
                        {[member.department, member.year || member.designation, idTag]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                      <p className="text-[11px] text-slate-500 font-semibold">{member.reason}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {member.telHref && (
                      <a
                        href={member.telHref}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-slate-200 text-xs font-extrabold transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call</span>
                      </a>
                    )}
                    {member.whatsappHref && (
                      <a
                        href={member.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-200 text-xs font-extrabold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate(profilePath)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-extrabold cursor-pointer"
                    >
                      <span>Profile</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>

                    {canManage && !isLeader && (
                      <button
                        type="button"
                        disabled={Boolean(removingUid)}
                        onClick={() =>
                          setConfirmRemoveUid(isConfirmingRemove ? null : member.uid)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>

                {isConfirmingRemove && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2 text-xs text-rose-900">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>
                        Remove <strong>{memberName}</strong> from {group.name}? They will remain an
                        active member of the parent Desk.
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={Boolean(removingUid)}
                        onClick={() => setConfirmRemoveUid(null)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(removingUid)}
                        onClick={() => handleRemoveMember(member, memberName)}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {removingUid === member.uid ? 'Removing...' : 'Confirm Remove'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
