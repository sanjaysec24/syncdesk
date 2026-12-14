import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckSquare, RefreshCw, Search, Square, UserPlus, X } from 'lucide-react';
import { User } from '../../types';
import { groupService, GroupActor } from '../../services/groupService';
import { getEligibleDeskMembersForGroup } from '../../utils/groupGovernance';
import { resolveUserDisplayName } from '../../utils/userDisplayName';
import { UserAvatar } from '../common/UserAvatar';

interface AddGroupMembersModalProps {
  isOpen: boolean;
  groupId: string;
  groupName: string;
  deskId: string;
  deskName: string;
  existingMemberIds: string[];
  actor: GroupActor;
  onClose: () => void;
  onAdded: (addedCount: number) => void;
}

export const AddGroupMembersModal: React.FC<AddGroupMembersModalProps> = ({
  isOpen,
  groupId,
  groupName,
  deskId,
  deskName,
  existingMemberIds,
  actor,
  onClose,
  onAdded
}) => {
  const [deskUsers, setDeskUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedUids, setSelectedUids] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  const loadCandidates = async () => {
    if (!deskId) return;
    setLoading(true);
    setError('');
    try {
      const members = await groupService.getParentDeskMemberUsers(deskId);
      setDeskUsers(members);
    } catch (err: any) {
      setError(err?.message || 'Unable to load active members from this Desk.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setSelectedUids(new Set());
    setSubmitting(false);
    void loadCandidates();
  }, [isOpen, deskId]);

  const candidates = useMemo(
    () => getEligibleDeskMembersForGroup(deskUsers, existingMemberIds, search),
    [deskUsers, existingMemberIds, search]
  );

  if (!isOpen) return null;

  const toggleUid = (uid: string) => {
    setSelectedUids(prev => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedUids(prev => {
      const next = new Set(prev);
      const allSelected = candidates.length > 0 && candidates.every(u => next.has(u.id));
      if (allSelected) {
        candidates.forEach(u => next.delete(u.id));
      } else {
        candidates.forEach(u => next.add(u.id));
      }
      return next;
    });
  };

  const handleConfirmAdd = async () => {
    if (submitting || selectedUids.size === 0) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await groupService.addMembersToGroup({
        groupId,
        candidateUids: Array.from(selectedUids),
        actor
      });
      onAdded(result.addedCount);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to add selected members to the group.');
    } finally {
      setSubmitting(false);
    }
  };

  const allFilteredSelected =
    candidates.length > 0 && candidates.every(u => selectedUids.has(u.id));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-group-members-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-[28px] border border-slate-200 shadow-2xl w-full max-w-xl my-auto overflow-hidden flex flex-col max-h-[86vh]"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100 text-[10px] font-extrabold uppercase tracking-wider">
              Parent Desk: {deskName}
            </span>
            <h2
              id="add-group-members-title"
              className="text-lg sm:text-xl font-black text-[#101B43] tracking-tight"
            >
              Add Members to {groupName}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Only active members of {deskName} who are not already in this group can be added.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer disabled:opacity-50"
            aria-label="Close add members dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3.5 border-b border-slate-100 bg-slate-50/70 space-y-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name, Reg No, Faculty ID, or department..."
              className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pl-10 pr-4 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={handleSelectAllFiltered}
              disabled={candidates.length === 0 || loading}
              className="inline-flex items-center gap-1.5 font-bold text-[#2563EB] hover:underline cursor-pointer disabled:opacity-40"
            >
              {allFilteredSelected ? (
                <CheckSquare className="w-4 h-4" />
              ) : (
                <Square className="w-4 h-4" />
              )}
              <span>{allFilteredSelected ? 'Deselect all' : `Select all (${candidates.length})`}</span>
            </button>

            <span className="font-bold text-slate-600">
              {selectedUids.size} selected
            </span>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-2.5 flex-1">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={loadCandidates}
                className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map(idx => (
                <div key={idx} className="h-14 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : candidates.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <p className="text-sm font-extrabold text-slate-700">
                {search.trim()
                  ? 'No eligible Desk members match your search.'
                  : 'All active members of this Desk are already in the group.'}
              </p>
              <p className="text-xs text-slate-500">
                New members must first have an active membership in {deskName}.
              </p>
            </div>
          ) : (
            candidates.map(user => {
              const checked = selectedUids.has(user.id);
              const displayName = resolveUserDisplayName(user, 'User');
              const idLabel =
                user.role === 'faculty'
                  ? user.employeeId
                    ? `Faculty ID: ${user.employeeId}`
                    : 'Faculty'
                  : user.regNumber
                  ? `Reg No: ${user.regNumber}`
                  : 'Student';

              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => toggleUid(user.id)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    checked
                      ? 'bg-blue-50/70 border-[#2563EB] shadow-2xs'
                      : 'bg-slate-50/70 border-slate-200/80 hover:border-blue-200'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      src={user.avatar}
                      name={displayName}
                      className="w-10 h-10 shrink-0"
                      roundedClassName="rounded-xl"
                    />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                        {displayName}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium truncate">
                        {[user.department, idLabel, user.year || user.designation]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                      checked
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'bg-white border-slate-300 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-3 bg-white">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || selectedUids.size === 0}
            onClick={handleConfirmAdd}
            className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold shadow-md shadow-blue-500/20 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            <span>
              {submitting
                ? 'Adding Members...'
                : `Add ${selectedUids.size || ''} Member${selectedUids.size === 1 ? '' : 's'}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
