import React, { useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '../components/admin/AdminLayout';
import { GroupAvatarBadge } from '../components/groups/GroupAvatarBadge';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { deskService, groupService } from '../services';
import { GroupTeam } from '../types';
import {
  getGroupParentDeskId,
  isGroupActiveWorkspace,
  isGroupApproved,
  isGroupArchivedOrSuspended
} from '../utils/groupGovernance';
import { useUserProfilesMap } from '../hooks/useUserProfilesMap';
import { optimizeCloudinaryImageUrl } from '../utils/cloudinaryMedia';
import {
  getDisplayNameInitials,
  resolveNameByUid,
  resolveUserDisplayName
} from '../utils/userDisplayName';
import {
  AlertTriangle,
  Archive,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  Globe,
  Lock,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Users,
  X,
  XCircle
} from 'lucide-react';

type AdminGroupTab = 'pending' | 'approved' | 'suspended' | 'rejected';

export const AdminGroupsPage: React.FC = () => {
  const { currentUser, users } = useApp();
  const activeAdminUid = auth.currentUser?.uid || currentUser.id;
  const [groups, setGroups] = useState<GroupTeam[]>([]);
  const [desks, setDesks] = useState<GroupTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [activeTab, setActiveTab] = useState<AdminGroupTab>('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [deskFilter, setDeskFilter] = useState<string>('all');

  const [processingGroupId, setProcessingGroupId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [inspectGroup, setInspectGroup] = useState<GroupTeam | null>(null);

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const [suspendModalGroup, setSuspendModalGroup] = useState<GroupTeam | null>(null);
  const [suspensionReason, setSuspensionReason] = useState('');

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    let groupsReady = false;
    let desksReady = false;

    const markReady = () => {
      if (groupsReady && desksReady) {
        setLoading(false);
      }
    };

    const unsubGroups = groupService.subscribeToGroups(
      list => {
        setGroups(list.filter(g => !g.isDeleted));
        groupsReady = true;
        markReady();
      },
      err => {
        setLoadError(err?.message || 'Unable to load groups queue.');
        groupsReady = true;
        markReady();
      }
    );

    const unsubDesks = deskService.subscribeToAllDesksAdmin(
      list => {
        setDesks(list);
        desksReady = true;
        markReady();
      },
      () => {
        desksReady = true;
        markReady();
      }
    );

    return () => {
      unsubGroups();
      unsubDesks();
    };
  }, [retryNonce]);

  const profilesMap = useUserProfilesMap(groups.flatMap(g => [g.leaderId, g.createdBy]));

  const handleApprove = async (group: GroupTeam) => {
    if (processingGroupId) return;
    setProcessingGroupId(group.id);
    setActionBanner(null);
    try {
      await groupService.approveGroup(
        group.id,
        activeAdminUid,
        resolveUserDisplayName(currentUser, 'Administrator')
      );
      setActionBanner({ type: 'success', text: `Approved sub-group "${group.name}".` });
      if (inspectGroup?.id === group.id) {
        setInspectGroup(null);
      }
    } catch (err: any) {
      console.error('Error approving group:', err);
      setActionBanner({ type: 'error', text: err?.message || 'Unable to approve sub-group.' });
    } finally {
      setProcessingGroupId(null);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupId || !rejectionReason.trim() || processingGroupId) return;
    setProcessingGroupId(selectedGroupId);
    setActionBanner(null);
    try {
      await groupService.rejectGroup(
        selectedGroupId,
        rejectionReason.trim(),
        activeAdminUid,
        resolveUserDisplayName(currentUser, 'Administrator')
      );
      setRejectModalOpen(false);
      setSelectedGroupId(null);
      setRejectionReason('');
      setActionBanner({ type: 'success', text: 'Sub-group request rejected.' });
      setInspectGroup(null);
    } catch (err: any) {
      console.error('Error rejecting group:', err);
      setActionBanner({ type: 'error', text: err?.message || 'Unable to reject sub-group.' });
    } finally {
      setProcessingGroupId(null);
    }
  };

  const handleSuspendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendModalGroup || !suspensionReason.trim() || processingGroupId) return;
    setProcessingGroupId(suspendModalGroup.id);
    setActionBanner(null);
    try {
      await groupService.suspendGroup(
        suspendModalGroup.id,
        suspensionReason.trim(),
        activeAdminUid,
        resolveUserDisplayName(currentUser, 'Administrator')
      );
      setActionBanner({
        type: 'success',
        text: `Suspended "${suspendModalGroup.name}". Members retain read-only notice until reactivated.`
      });
      setSuspendModalGroup(null);
      setSuspensionReason('');
      setInspectGroup(null);
    } catch (err: any) {
      console.error('Error suspending group:', err);
      setActionBanner({ type: 'error', text: err?.message || 'Unable to suspend sub-group.' });
    } finally {
      setProcessingGroupId(null);
    }
  };

  const handleReactivate = async (group: GroupTeam) => {
    if (processingGroupId) return;
    setProcessingGroupId(group.id);
    setActionBanner(null);
    try {
      await groupService.reactivateGroup(
        group.id,
        activeAdminUid,
        resolveUserDisplayName(currentUser, 'Administrator')
      );
      setActionBanner({ type: 'success', text: `Reactivated "${group.name}".` });
      if (inspectGroup?.id === group.id) {
        setInspectGroup(null);
      }
    } catch (err: any) {
      console.error('Error reactivating group:', err);
      setActionBanner({ type: 'error', text: err?.message || 'Unable to reactivate sub-group.' });
    } finally {
      setProcessingGroupId(null);
    }
  };

  const deskMatchesFilter = (group: GroupTeam) => {
    if (deskFilter === 'all') return true;
    return getGroupParentDeskId(group) === deskFilter;
  };

  const searchMatches = (group: GroupTeam) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    const parentDesk = desks.find(d => d.id === getGroupParentDeskId(group));
    const creatorName = resolveNameByUid(
      group.leaderId || group.createdBy,
      profilesMap,
      undefined,
      ''
    );
    const haystack = [
      group.name,
      group.category,
      group.description,
      group.purpose,
      group.room,
      parentDesk?.name,
      creatorName
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  };

  const filteredByDeskAndSearch = useMemo(
    () => groups.filter(g => deskMatchesFilter(g) && searchMatches(g)),
    [groups, deskFilter, searchTerm, desks, profilesMap]
  );

  const pendingGroups = useMemo(
    () =>
      filteredByDeskAndSearch.filter(
        g => g.groupStatus === 'pending' || (g.status as string) === 'pending'
      ),
    [filteredByDeskAndSearch]
  );

  const approvedGroups = useMemo(
    () => filteredByDeskAndSearch.filter(g => isGroupActiveWorkspace(g)),
    [filteredByDeskAndSearch]
  );

  const suspendedGroups = useMemo(
    () =>
      filteredByDeskAndSearch.filter(
        g =>
          g.groupStatus !== 'rejected' &&
          g.groupStatus !== 'pending' &&
          (g.status as string) !== 'pending' &&
          isGroupArchivedOrSuspended(g)
      ),
    [filteredByDeskAndSearch]
  );

  const rejectedGroups = useMemo(
    () => filteredByDeskAndSearch.filter(g => g.groupStatus === 'rejected'),
    [filteredByDeskAndSearch]
  );

  const currentList =
    activeTab === 'pending'
      ? pendingGroups
      : activeTab === 'approved'
      ? approvedGroups
      : activeTab === 'suspended'
      ? suspendedGroups
      : rejectedGroups;

  const getStatusChip = (group: GroupTeam) => {
    if (group.groupStatus === 'rejected') {
      return {
        label: 'Rejected',
        className: 'bg-rose-50 text-rose-700 border border-rose-200'
      };
    }
    if (group.groupStatus === 'pending' || (group.status as string) === 'pending') {
      return {
        label: 'Pending',
        className: 'bg-amber-50 text-amber-700 border border-amber-200'
      };
    }
    if (group.isSuspended || group.status === 'suspended') {
      return {
        label: 'Suspended',
        className: 'bg-rose-50 text-rose-700 border border-rose-200'
      };
    }
    if (isGroupArchivedOrSuspended(group)) {
      return {
        label: 'Archived',
        className: 'bg-slate-100 text-slate-700 border border-slate-200'
      };
    }
    if (isGroupApproved(group)) {
      return {
        label: 'Active',
        className: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
      };
    }
    return {
      label: group.groupStatus || 'Pending',
      className: 'bg-slate-100 text-slate-700 border border-slate-200'
    };
  };

  return (
    <AdminLayout
      title="Groups & Teams Governance"
      subtitle="Review, inspect, approve, suspend, or reactivate student and faculty sub-groups across official Desks."
    >
      <div className="space-y-6">
        {/* Filter & Search Bar */}
        <div className="bg-white rounded-[24px] p-4 border border-slate-200 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'pending', label: 'Pending', count: pendingGroups.length, icon: Clock },
                { id: 'approved', label: 'Active', count: approvedGroups.length, icon: CheckCircle2 },
                { id: 'suspended', label: 'Suspended / Archived', count: suspendedGroups.length, icon: Archive },
                { id: 'rejected', label: 'Rejected', count: rejectedGroups.length, icon: XCircle }
              ] as const
            ).map(tab => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2.5 px-3.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 bg-slate-50 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search group, leader, desk..."
                className="w-full sm:w-56 bg-slate-50 border border-slate-200 rounded-xl py-2 pl-9 pr-3 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="relative">
              <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={deskFilter}
                onChange={e => setDeskFilter(e.target.value)}
                aria-label="Filter by parent Desk"
                className="w-full sm:w-52 bg-slate-50 border border-slate-200 rounded-xl py-2 pl-8 pr-3 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                <option value="all">All Parent Desks</option>
                {desks.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {actionBanner && (
          <div
            className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-3 ${
              actionBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {actionBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{actionBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              className="text-xs font-bold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {loadError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => setRetryNonce(n => n + 1)}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500 mt-3 font-bold">Loading groups governance queue...</p>
          </div>
        ) : currentList.length === 0 ? (
          <div className="bg-white rounded-[28px] p-12 text-center border border-slate-200 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-slate-900">
              No {activeTab === 'suspended' ? 'suspended or archived' : activeTab} groups found
            </h3>
            <p className="text-xs text-slate-500">
              Adjust your search or Desk filter, or check another review queue.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {currentList.map(group => {
              const leaderUid = group.leaderId || group.createdBy;
              const leader =
                profilesMap.get(leaderUid || '') || users.find(u => u.id === leaderUid);
              const leaderName = resolveNameByUid(leaderUid, profilesMap, undefined, 'User');
              const leaderRole = leader?.role || 'member';
              const parentDeskId = getGroupParentDeskId(group);
              const parentDesk = desks.find(d => d.id === parentDeskId);
              const isBusy = processingGroupId === group.id;
              const statusChip = getStatusChip(group);
              const memberCount = group.membersCount || group.members?.length || 0;

              return (
                <div
                  key={group.id}
                  className="bg-white rounded-[24px] p-6 sm:p-7 shadow-sm border border-slate-200/80 space-y-5 flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <GroupAvatarBadge
                          name={group.name}
                          avatar={group.avatar}
                          category={group.category}
                          sizeClass="w-14 h-14"
                          iconClass="w-6 h-6"
                          roundedClass="rounded-2xl"
                        />
                        <div className="min-w-0">
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-extrabold text-[10px] uppercase border border-blue-100 inline-block">
                            {group.category}
                          </span>
                          <h3 className="text-lg font-black text-slate-900 mt-1 truncate">
                            {group.name}
                          </h3>
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${statusChip.className}`}
                      >
                        {statusChip.label}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-3">
                      {group.description}
                    </p>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span className="truncate font-semibold">
                          {parentDesk?.name || parentDeskId || 'Official Desk'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <Users className="w-4 h-4 text-blue-600 shrink-0" />
                        <span className="font-semibold">
                          {memberCount} {memberCount === 1 ? 'Member' : 'Members'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <MapPin className="w-4 h-4 text-purple-600 shrink-0" />
                        <span className="truncate">{group.room || 'TBD'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        {group.visibility === 'private' ? (
                          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                        ) : (
                          <Globe className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        <span className="capitalize font-semibold">
                          {group.visibility || 'desk'} • {group.joiningPolicy || 'approval'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {leader?.avatar ? (
                          <img
                            src={optimizeCloudinaryImageUrl(leader.avatar)}
                            alt={leaderName}
                            loading="lazy"
                            decoding="async"
                            className="w-9 h-9 rounded-xl object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-xl bg-blue-100 text-[#2563EB] text-xs font-extrabold flex items-center justify-center shrink-0">
                            {getDisplayNameInitials(leaderName, 'U')}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            Group Leader
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 truncate">
                            {leaderName} ({leaderRole})
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setInspectGroup(group)}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                    </div>

                    {group.rejectionReason && (
                      <div className="p-3 rounded-2xl bg-rose-50 border border-rose-100 text-xs text-rose-900 space-y-1">
                        <span className="font-bold">Rejection Reason:</span>
                        <p>{group.rejectionReason}</p>
                      </div>
                    )}

                    {group.suspensionReason && (group.isSuspended || group.status === 'suspended') && (
                      <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                        <span className="font-bold">Suspension Reason:</span>
                        <p>{group.suspensionReason}</p>
                      </div>
                    )}
                  </div>

                  {/* Contextual Governance Actions */}
                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5">
                    {activeTab === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={Boolean(processingGroupId)}
                          onClick={() => {
                            setSelectedGroupId(group.id);
                            setRejectModalOpen(true);
                          }}
                          className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-4 h-4" />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(processingGroupId)}
                          onClick={() => handleApprove(group)}
                          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-4 h-4" />
                          <span>{isBusy ? 'Approving...' : 'Approve Group'}</span>
                        </button>
                      </>
                    )}

                    {activeTab === 'approved' && (
                      <button
                        type="button"
                        disabled={Boolean(processingGroupId)}
                        onClick={() => {
                          setSuspendModalGroup(group);
                          setSuspensionReason('');
                        }}
                        className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-extrabold text-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        <span>Suspend Group</span>
                      </button>
                    )}

                    {(activeTab === 'suspended' || activeTab === 'rejected') && (
                      <button
                        type="button"
                        disabled={Boolean(processingGroupId)}
                        onClick={() => handleReactivate(group)}
                        className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>{isBusy ? 'Reactivating...' : 'Reactivate Group'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Inspect Group Detail Modal */}
        {inspectGroup && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-[28px] shadow-2xl border border-slate-100 max-w-xl w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3.5 min-w-0">
                  <GroupAvatarBadge
                    name={inspectGroup.name}
                    avatar={inspectGroup.avatar}
                    category={inspectGroup.category}
                    sizeClass="w-14 h-14"
                    iconClass="w-6 h-6"
                    roundedClass="rounded-2xl"
                  />
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600">
                      {inspectGroup.category}
                    </span>
                    <h3 className="text-xl font-black text-slate-900 truncate">{inspectGroup.name}</h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectGroup(null)}
                  className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-xs sm:text-sm text-slate-700">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Description
                  </span>
                  <p className="text-slate-700 leading-relaxed">{inspectGroup.description}</p>
                </div>

                {inspectGroup.purpose && (
                  <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600">
                      Purpose & Goals
                    </span>
                    <p className="text-slate-800 font-semibold">{inspectGroup.purpose}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Parent Desk
                    </span>
                    <span className="font-extrabold text-slate-900">
                      {desks.find(d => d.id === getGroupParentDeskId(inspectGroup))?.name ||
                        getGroupParentDeskId(inspectGroup)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Members Count
                    </span>
                    <span className="font-extrabold text-slate-900">
                      {inspectGroup.membersCount || inspectGroup.members?.length || 0} members
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Joining Policy
                    </span>
                    <span className="font-extrabold text-slate-900 capitalize">
                      {inspectGroup.joiningPolicy || 'approval'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Visibility & Room
                    </span>
                    <span className="font-extrabold text-slate-900 capitalize">
                      {inspectGroup.visibility || 'desk'} • {inspectGroup.room || 'TBD'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 col-span-2">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Meeting Schedule
                    </span>
                    <span className="font-extrabold text-slate-900">
                      {inspectGroup.meetingTime || 'Flexible schedule'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setInspectGroup(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-extrabold text-xs cursor-pointer"
                >
                  Close
                </button>
                {inspectGroup.groupStatus === 'pending' && (
                  <button
                    type="button"
                    disabled={Boolean(processingGroupId)}
                    onClick={() => handleApprove(inspectGroup)}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer"
                  >
                    Approve Group
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Reject Reason Modal */}
        {rejectModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-[28px] shadow-2xl border border-slate-100 max-w-md w-full p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <h3 className="text-lg font-black text-slate-900">Reject Group Request</h3>
                <button
                  type="button"
                  disabled={Boolean(processingGroupId)}
                  onClick={() => setRejectModalOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleRejectSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Reason for Rejection
                  </label>
                  <textarea
                    rows={3}
                    value={rejectionReason}
                    onChange={e => setRejectionReason(e.target.value)}
                    placeholder="Provide clear feedback or reasons for rejecting this group..."
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={Boolean(processingGroupId)}
                    onClick={() => setRejectModalOpen(false)}
                    className="px-5 py-3 rounded-2xl bg-slate-100 text-slate-700 font-extrabold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={Boolean(processingGroupId) || !rejectionReason.trim()}
                    className="px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-lg shadow-rose-500/25 cursor-pointer disabled:opacity-50"
                  >
                    {processingGroupId ? 'Rejecting...' : 'Confirm Rejection'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Suspend Group Modal */}
        {suspendModalGroup && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-[28px] shadow-2xl border border-slate-100 max-w-md w-full p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-black text-slate-900">Suspend Group</h3>
                  <p className="text-xs text-slate-500 font-semibold mt-0.5">
                    {suspendModalGroup.name}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(processingGroupId)}
                  onClick={() => setSuspendModalGroup(null)}
                  className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSuspendSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Suspension Reason
                  </label>
                  <textarea
                    rows={3}
                    value={suspensionReason}
                    onChange={e => setSuspensionReason(e.target.value)}
                    placeholder="Explain why this group is being temporarily suspended..."
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={Boolean(processingGroupId)}
                    onClick={() => setSuspendModalGroup(null)}
                    className="px-5 py-3 rounded-2xl bg-slate-100 text-slate-700 font-extrabold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={Boolean(processingGroupId) || !suspensionReason.trim()}
                    className="px-6 py-3 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs shadow-lg shadow-amber-500/25 cursor-pointer disabled:opacity-50"
                  >
                    {processingGroupId ? 'Suspending...' : 'Confirm Suspension'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
};
