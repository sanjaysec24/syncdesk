import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { deskService, groupService, membershipService } from '../services';
import type { MemberAvailabilityRecord, TimetableSlotMeta } from '../services/availabilityService';
import { GroupAnnouncement, GroupTeam, User, DayOfWeek } from '../types';
import {
  canInviteMembersToGroup,
  canManageGroup,
  getGroupParentDeskId,
  isGroupActiveWorkspace,
  isGroupLeader,
  isGroupMember
} from '../utils/groupGovernance';
import { computeGroupSmartAvailability } from '../utils/groupAvailability';
import { buildMemberProfilePath } from '../utils/memberProfile';
import { formatFirestoreErrorMessage } from '../utils/firestoreError';
import { useUserProfilesMap } from '../hooks/useUserProfilesMap';
import {
  isValidSnapshotDisplayName,
  resolveNameByUid,
  resolveUserDisplayName
} from '../utils/userDisplayName';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { UserAvatar } from '../components/common/UserAvatar';
import { CoverBanner } from '../components/common/CoverBanner';
import { GroupAvatarBadge } from '../components/groups/GroupAvatarBadge';
import { SmartAvailabilityCard } from '../components/groups/SmartAvailabilityCard';
import { AvailabilityDetailModal } from '../components/groups/AvailabilityDetailModal';
import { AddGroupMembersModal } from '../components/groups/AddGroupMembersModal';
import { GroupMembersTab } from '../components/groups/GroupMembersTab';
import { GroupDiscussionTab } from '../components/groups/GroupDiscussionTab';
import { GroupProjectsTab } from '../components/groups/GroupProjectsTab';
import { GroupAnnouncementsTab } from '../components/groups/GroupAnnouncementsTab';
import { GroupActivityTab } from '../components/groups/GroupActivityTab';
import { GroupSettingsTab } from '../components/groups/GroupSettingsTab';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  Crown,
  FolderGit2,
  Layers,
  Lock,
  MapPin,
  MessageSquare,
  Pencil,
  Settings,
  UserPlus,
  Users
} from 'lucide-react';

type GroupTab =
  | 'overview'
  | 'members'
  | 'discussion'
  | 'projects'
  | 'announcements'
  | 'activity'
  | 'settings';

export const GroupWorkspacePage: React.FC = () => {
  const { deskId, groupId } = useParams<{ deskId?: string; groupId: string }>();
  const { currentUser, verifiedAdminTier } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const activeUid = auth.currentUser?.uid || currentUser.id;
  const isAdmin = currentUser.role === 'admin' && Boolean(verifiedAdminTier);

  const [group, setGroup] = useState<GroupTeam | null>(null);
  const [groupLoaded, setGroupLoaded] = useState(false);
  const [groupError, setGroupError] = useState('');

  const [parentDesk, setParentDesk] = useState<GroupTeam | null>(null);
  const [deskLoaded, setDeskLoaded] = useState(false);
  const [activeDeskIds, setActiveDeskIds] = useState<string[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);

  const [memberRecords, setMemberRecords] = useState<MemberAvailabilityRecord[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState('');
  const [availabilityRetryNonce, setAvailabilityRetryNonce] = useState(0);

  const [searchParams, setSearchParams] = useSearchParams();
  const [overviewAnnouncements, setOverviewAnnouncements] = useState<GroupAnnouncement[]>([]);
  const [activeTab, setActiveTab] = useState<GroupTab>(() => {
    const t = searchParams.get('tab');
    const validTabs: GroupTab[] = ['overview', 'members', 'discussion', 'projects', 'announcements', 'activity', 'settings'];
    return validTabs.includes(t as GroupTab) ? (t as GroupTab) : 'overview';
  });

  useEffect(() => {
    const t = searchParams.get('tab');
    const validTabs: GroupTab[] = ['overview', 'members', 'discussion', 'projects', 'announcements', 'activity', 'settings'];
    if (t && validTabs.includes(t as GroupTab) && t !== activeTab) {
      setActiveTab(t as GroupTab);
    }
  }, [searchParams]);

  const handleTabChange = (tab: GroupTab) => {
    setActiveTab(tab);
    if (tab === 'overview') {
      searchParams.delete('tab');
      setSearchParams(searchParams, { replace: true });
    } else {
      searchParams.set('tab', tab);
      setSearchParams(searchParams, { replace: true });
    }
  };
  const [availabilityModalOpen, setAvailabilityModalOpen] = useState(false);
  const [selectedAvailabilityCell, setSelectedAvailabilityCell] = useState<{
    day: DayOfWeek;
    slot: TimetableSlotMeta;
  } | null>(null);
  const [addMembersModalOpen, setAddMembersModalOpen] = useState(false);
  const [joiningGroup, setJoiningGroup] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!groupId) {
      setGroup(null);
      setGroupLoaded(true);
      return;
    }

    setGroupLoaded(false);
    setGroupError('');
    const unsub = groupService.subscribeToGroupById(
      groupId,
      g => {
        setGroup(g);
        setGroupLoaded(true);
      },
      err => {
        setGroupError(formatFirestoreErrorMessage(err, 'Unable to load this group workspace.'));
        setGroupLoaded(true);
      }
    );

    return () => unsub();
  }, [groupId]);

  const resolvedDeskId = getGroupParentDeskId(group) || deskId || '';

  useEffect(() => {
    if (!resolvedDeskId) {
      setParentDesk(null);
      setDeskLoaded(true);
    } else {
      setDeskLoaded(false);
      const unsubDesk = deskService.subscribeToDeskById(
        resolvedDeskId,
        d => {
          setParentDesk(d);
          setDeskLoaded(true);
        },
        () => setDeskLoaded(true)
      );
      return () => unsubDesk();
    }
  }, [resolvedDeskId]);

  useEffect(() => {
    const unsubMemberships = membershipService.subscribeToUserDeskMemberships(
      activeUid,
      state => {
        setActiveDeskIds(state.activeDeskIds);
        setMembershipsLoaded(true);
      },
      () => setMembershipsLoaded(true)
    );
    return () => unsubMemberships();
  }, [activeUid]);

  const memberIdsKey = useMemo(
    () => (Array.isArray(group?.members) ? [...group!.members].sort().join('|') : ''),
    [group?.members]
  );

  useEffect(() => {
    if (!group?.id || !Array.isArray(group.members) || group.members.length === 0) {
      setMemberRecords([]);
      setAvailabilityLoading(false);
      setAvailabilityError('');
      return;
    }

    setAvailabilityLoading(true);
    setAvailabilityError('');
    const unsub = groupService.subscribeToGroupMembersAvailability(
      group.members,
      ({ records, loading, error }) => {
        setMemberRecords(records);
        setAvailabilityLoading(loading);
        setAvailabilityError(error);
      }
    );

    return () => unsub();
  }, [group?.id, memberIdsKey, availabilityRetryNonce]);

  const viewerIsMember = isGroupMember(group, activeUid);
  const viewerIsLeader = isGroupLeader(group, activeUid);
  const viewerCanManage = canManageGroup(group, activeUid, isAdmin);
  const viewerCanInvite = canInviteMembersToGroup(group, activeUid, isAdmin);
  const groupIsActive = isGroupActiveWorkspace(group);

  useEffect(() => {
    if (!group?.id || !(viewerIsMember || isAdmin)) {
      setOverviewAnnouncements([]);
      return;
    }
    const unsub = groupService.subscribeToGroupAnnouncements(
      group.id,
      list => setOverviewAnnouncements(list.slice(0, 3)),
      () => {}
    );
    return () => unsub();
  }, [group?.id, viewerIsMember, isAdmin]);

  const smartAvailability = useMemo(
    () => computeGroupSmartAvailability(memberRecords, group?.members || [], now),
    [memberRecords, group?.members, now]
  );

  const memberUsers = useMemo(
    () => memberRecords.map(r => r.user).filter((u): u is User => Boolean(u)),
    [memberRecords]
  );

  const leaderUser = useMemo(
    () => memberUsers.find(u => u.id === group?.leaderId) || null,
    [memberUsers, group?.leaderId]
  );

  const profileLookupUids = useMemo(
    () => [group?.leaderId, group?.createdBy, ...(group?.members || [])],
    [group?.leaderId, group?.createdBy, group?.members]
  );
  const profilesMap = useUserProfilesMap(profileLookupUids, memberUsers);

  const leaderDisplayName = useMemo(
    () =>
      resolveNameByUid(
        group?.leaderId || group?.createdBy,
        profilesMap,
        resolveUserDisplayName(leaderUser, ''),
        'User'
      ),
    [group?.leaderId, group?.createdBy, profilesMap, leaderUser]
  );

  const hasParentDeskAccess = useMemo(() => {
    if (isAdmin) return true;
    if (!resolvedDeskId) return false;
    return (
      activeDeskIds.includes(resolvedDeskId) ||
      parentDesk?.leaderId === activeUid ||
      (Array.isArray(parentDesk?.members) && parentDesk!.members.includes(activeUid))
    );
  }, [isAdmin, resolvedDeskId, activeDeskIds, parentDesk, activeUid]);

  const deskParamMismatch = Boolean(
    deskId && group && getGroupParentDeskId(group) && getGroupParentDeskId(group) !== deskId
  );

  const actor = useMemo(
    () => ({
      uid: activeUid,
      name: resolveUserDisplayName(currentUser, 'User'),
      avatar: currentUser.avatar || '',
      isAdmin
    }),
    [activeUid, currentUser, isAdmin]
  );

  const handleJoinOpenGroup = async () => {
    if (!group || joiningGroup) return;
    setJoiningGroup(true);
    setStatusBanner(null);
    try {
      await groupService.joinGroup(group.id, activeUid, actor);
      setStatusBanner({
        type: 'success',
        text: `You joined ${group.name}. Welcome to the team!`
      });
    } catch (err: any) {
      setStatusBanner({
        type: 'error',
        text: err?.message || 'Unable to join this group.'
      });
    } finally {
      setJoiningGroup(false);
    }
  };

  if (!groupLoaded || !deskLoaded || !membershipsLoaded) {
    return (
      <div className="min-h-screen bg-[#F6F7FB] flex items-center justify-center p-4 font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 max-w-sm w-full">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-bold text-slate-700">Loading group workspace...</p>
        </div>
      </div>
    );
  }

  if (!group || group.isDeleted || deskParamMismatch || !hasParentDeskAccess || groupError) {
    return (
      <div className="min-h-screen bg-[#F6F7FB] font-['Plus_Jakarta_Sans',sans-serif] pb-24 md:pb-12">
        <Header />
        <main className="max-w-xl mx-auto px-4 py-12">
          <div className="bg-white rounded-[28px] border border-slate-200 shadow-lg p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              {!group || deskParamMismatch ? (
                <AlertTriangle className="w-6 h-6" />
              ) : (
                <Lock className="w-6 h-6" />
              )}
            </div>
            <h2 className="text-xl font-black text-[#14264B]">
              {groupError
                ? 'Unable to Load Group'
                : !group || group.isDeleted
                ? 'Group Not Found'
                : deskParamMismatch
                ? 'Group Does Not Belong to This Desk'
                : 'Parent Desk Membership Required'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {groupError ||
                (!group || group.isDeleted
                  ? 'This group no longer exists or has been removed.'
                  : deskParamMismatch
                  ? 'Every group belongs strictly to one parent Desk. Please open this group from its parent Desk.'
                  : 'You must be an active member of the parent Desk before opening this group workspace.')}
            </p>
            <button
              type="button"
              onClick={() =>
                navigate(deskId ? `/desks/${deskId}/groups` : '/groups')
              }
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Groups</span>
            </button>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  const tabs: Array<{ id: GroupTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Layers },
    { id: 'members', label: 'Team Members', icon: Users },
    { id: 'discussion', label: 'Team Discussion', icon: MessageSquare },
    { id: 'projects', label: 'Shared Projects', icon: FolderGit2 },
    { id: 'announcements', label: 'Announcements', icon: Bell },
    { id: 'activity', label: 'Activity', icon: Activity },
    { id: 'settings', label: 'Settings', icon: Settings }
  ];

  const isPending = group.groupStatus === 'pending';
  const isRejected = group.groupStatus === 'rejected';
  const isSuspended = group.isSuspended || group.status === 'suspended';
  const isArchived = group.status === 'archived';
  const canSelfJoinOpenGroup =
    !viewerIsMember &&
    groupIsActive &&
    (group.joiningPolicy || 'approval') === 'open' &&
    hasParentDeskAccess;

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex flex-col justify-between pb-24 md:pb-12 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <Header />

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <BackButton
          fallbackPath={resolvedDeskId ? `/desks/${resolvedDeskId}/groups` : '/groups'}
          onBeforeNavigate={() => {
            if (availabilityModalOpen) {
              setAvailabilityModalOpen(false);
              setSelectedAvailabilityCell(null);
              return true;
            }
            if (addMembersModalOpen) {
              setAddMembersModalOpen(false);
              return true;
            }
            if (activeTab !== 'overview') {
              handleTabChange('overview');
              return true;
            }
          }}
        />

        {/* Group Hero Header */}
        <div className="bg-white rounded-[24px] shadow-sm border border-slate-200/80 overflow-hidden">
          <CoverBanner
            src={group.coverImage}
            alt={`${group.name} cover banner`}
            heightClass="h-28 sm:h-36"
            showDefaultWhenEmpty
          />
          <div className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-5 min-w-0 -mt-12 sm:-mt-14 relative z-10">
              <div className="rounded-3xl ring-4 ring-white bg-white shadow-md">
                <GroupAvatarBadge
                  name={group.name}
                  avatar={group.avatar}
                  category={group.category}
                  sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                  iconClass="w-9 h-9"
                  roundedClass="rounded-3xl"
                />
              </div>
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-extrabold text-[10px] uppercase tracking-wider border border-blue-100">
                  {group.category}
                </span>
                {resolvedDeskId && (
                  <button
                    type="button"
                    onClick={() => navigate(`/desk/${resolvedDeskId}`)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-[10px] uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    <Building2 className="w-3 h-3 text-blue-600" />
                    <span>{parentDesk?.name || 'Parent Desk'}</span>
                  </button>
                )}
                {isPending && (
                  <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-extrabold text-[10px] uppercase">
                    Pending Approval
                  </span>
                )}
                {isRejected && (
                  <span className="px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-extrabold text-[10px] uppercase">
                    Rejected
                  </span>
                )}
                {isSuspended && (
                  <span className="px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-extrabold text-[10px] uppercase">
                    Suspended
                  </span>
                )}
                {isArchived && !isRejected && (
                  <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-extrabold text-[10px] uppercase">
                    Archived
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-[#101B45] tracking-tight truncate">
                {group.name}
              </h1>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-600" />
                  <span>Leader: {leaderDisplayName}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-blue-600" />
                  <span>
                    {group.members?.length || group.membersCount || 0}{' '}
                    {(group.members?.length || 0) === 1 ? 'Member' : 'Members'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {viewerCanInvite && groupIsActive && (
              <button
                type="button"
                onClick={() => setAddMembersModalOpen(true)}
                className="px-4 py-2.5 rounded-2xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs shadow-md shadow-blue-500/20 inline-flex items-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Members</span>
              </button>
            )}

            {viewerCanManage && (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Group</span>
              </button>
            )}

            {canSelfJoinOpenGroup && (
              <button
                type="button"
                disabled={joiningGroup}
                onClick={handleJoinOpenGroup}
                className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                <span>{joiningGroup ? 'Joining...' : 'Join Open Group'}</span>
              </button>
            )}
          </div>
          </div>
        </div>

        {(isPending || isRejected || isSuspended || isArchived) && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-bold flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              {isPending &&
                'This group is pending administrator approval. Leader can prepare metadata while approval is in progress.'}
              {isRejected &&
                `This group request was rejected${
                  group.rejectionReason ? `: ${group.rejectionReason}` : '.'
                }`}
              {isSuspended &&
                `This group has been suspended by an administrator${
                  group.suspensionReason ? `: ${group.suspensionReason}` : '.'
                }`}
              {isArchived &&
                !isRejected &&
                'This group is archived. Collaborative actions are read-only.'}
            </div>
          </div>
        )}

        {statusBanner && (
          <div
            className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-3 ${
              statusBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {statusBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{statusBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-xs underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 7-Tab Navigation Bar */}
        <div className="bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-2xs overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max">
            {tabs.map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabChange(tab.id)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <SmartAvailabilityCard
              summary={smartAvailability}
              loading={availabilityLoading}
              error={availabilityError}
              onRetry={() => setAvailabilityRetryNonce(n => n + 1)}
              onSelectCell={(day, slot) => {
                setSelectedAvailabilityCell({ day, slot });
                setAvailabilityModalOpen(true);
              }}
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <div className="bg-white rounded-[24px] p-6 sm:p-7 shadow-sm border border-slate-200/80 space-y-4">
                  <h3 className="text-lg font-black text-[#101B45]">Group Mission & Objectives</h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                    {group.description || 'No description provided yet.'}
                  </p>
                  {group.purpose && (
                    <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-100 space-y-1">
                      <span className="text-[10px] font-extrabold text-blue-700 uppercase">
                        Core Purpose
                      </span>
                      <p className="text-xs font-semibold text-slate-800">{group.purpose}</p>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                    <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                      <Clock className="w-5 h-5 text-indigo-600 shrink-0" />
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">
                          Regular Meet Time
                        </span>
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {group.meetingTime || 'TBD'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                      <MapPin className="w-5 h-5 text-purple-600 shrink-0" />
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">
                          Workspace Room
                        </span>
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {group.room || parentDesk?.room || 'TBD'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Announcements Preview */}
                <div className="bg-white rounded-[24px] p-6 sm:p-7 shadow-sm border border-slate-200/80 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-black text-[#101B45]">Recent Announcements</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('announcements')}
                      className="text-xs font-extrabold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      View all →
                    </button>
                  </div>
                  {overviewAnnouncements.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      No group announcements posted yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {overviewAnnouncements.map(item => (
                        <div
                          key={item.id}
                          className="p-4 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-blue-950">
                            <span>{item.title}</span>
                            <span className="text-[10px] text-slate-500 uppercase">
                              {item.priority}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 line-clamp-2">{item.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Group Members Snapshot */}
              <div className="bg-white rounded-[24px] p-6 shadow-sm border border-slate-200/80 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-black text-[#101B45]">
                    Team Members ({smartAvailability.totalMembers})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('members')}
                    className="text-xs font-extrabold text-blue-600 hover:underline cursor-pointer"
                  >
                    Manage →
                  </button>
                </div>

                <div className="space-y-2.5">
                  {smartAvailability.allMembers.slice(0, 6).map(m => {
                    const memberName = isValidSnapshotDisplayName(m.name)
                      ? m.name
                      : resolveNameByUid(m.uid, profilesMap, m.name, 'User');
                    return (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() =>
                        navigate(
                          buildMemberProfilePath(m.uid, {
                            deskId: resolvedDeskId,
                            groupId: group.id,
                            from: location.pathname
                          })
                        )
                      }
                      className="w-full text-left flex items-center justify-between p-3 rounded-2xl bg-slate-50 hover:bg-blue-50/60 border border-slate-100 hover:border-blue-200 transition-colors gap-2 cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          src={m.avatar}
                          name={memberName}
                          className="w-10 h-10 shrink-0"
                          roundedClassName="rounded-xl"
                        />
                        <div className="min-w-0">
                          <h4 className="font-extrabold text-slate-900 group-hover:text-[#2563EB] text-xs truncate transition-colors">
                            {memberName}
                          </h4>
                          <p className="text-[10px] text-slate-500 font-semibold truncate">
                            {(m.department || 'Campus').split(' ')[0]} • {m.role}
                          </p>
                        </div>
                      </div>
                      {m.uid === group.leaderId ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-extrabold border border-amber-200 shrink-0">
                          Leader
                        </span>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                            m.category === 'free'
                              ? 'bg-emerald-50 text-emerald-700'
                              : m.category === 'busy'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-slate-200/70 text-slate-600'
                          }`}
                        >
                          {m.category === 'free' ? 'Free' : m.category === 'busy' ? 'Busy' : 'Away'}
                        </span>
                      )}
                    </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'members' && (
          <GroupMembersTab
            group={group}
            deskId={resolvedDeskId}
            evaluatedMembers={smartAvailability.allMembers}
            canManage={viewerCanManage}
            canInvite={viewerCanInvite}
            isGroupActive={groupIsActive}
            actor={actor}
            onOpenAddMembers={() => setAddMembersModalOpen(true)}
            onStatusBanner={setStatusBanner}
          />
        )}

        {activeTab === 'discussion' && (
          <GroupDiscussionTab
            group={group}
            deskId={resolvedDeskId}
            currentUser={currentUser}
            isGroupActive={groupIsActive}
            isGroupMember={viewerIsMember || isAdmin}
          />
        )}

        {activeTab === 'projects' && (
          <GroupProjectsTab
            group={group}
            deskId={resolvedDeskId}
            currentUser={currentUser}
            isGroupMember={viewerIsMember || isAdmin}
            canModerate={viewerCanManage}
            isGroupActive={groupIsActive}
            actor={actor}
            onStatusBanner={setStatusBanner}
          />
        )}

        {activeTab === 'announcements' && (
          <GroupAnnouncementsTab
            group={group}
            deskId={resolvedDeskId}
            canManage={viewerCanManage}
            isGroupMember={viewerIsMember || isAdmin}
            isGroupActive={groupIsActive}
            actor={actor}
            onStatusBanner={setStatusBanner}
          />
        )}

        {activeTab === 'activity' && (
          <GroupActivityTab group={group} isGroupMember={viewerIsMember || isAdmin} />
        )}

        {activeTab === 'settings' && (
          <GroupSettingsTab
            group={group}
            deskName={parentDesk?.name || 'Official Desk'}
            currentUser={currentUser}
            memberUsers={memberUsers}
            canManage={viewerCanManage}
            isLeader={viewerIsLeader}
            isMember={viewerIsMember}
            actor={actor}
            onStatusBanner={setStatusBanner}
            onLeftGroup={() =>
              navigate(resolvedDeskId ? `/desks/${resolvedDeskId}/groups` : '/groups', {
                replace: true
              })
            }
          />
        )}
      </main>

      <AvailabilityDetailModal
        isOpen={availabilityModalOpen}
        deskId={resolvedDeskId}
        groupId={group.id}
        groupName={group.name}
        leaderId={group.leaderId}
        summary={smartAvailability}
        selectedCell={selectedAvailabilityCell}
        onClose={() => {
          setAvailabilityModalOpen(false);
          setSelectedAvailabilityCell(null);
        }}
      />

      <AddGroupMembersModal
        isOpen={addMembersModalOpen}
        groupId={group.id}
        groupName={group.name}
        deskId={resolvedDeskId}
        deskName={parentDesk?.name || 'Official Desk'}
        existingMemberIds={group.members || []}
        actor={actor}
        onClose={() => setAddMembersModalOpen(false)}
        onAdded={addedCount => {
          setStatusBanner({
            type: 'success',
            text: `Added ${addedCount} Desk member${addedCount === 1 ? '' : 's'} to ${group.name}.`
          });
        }}
      />

      <footer className="max-w-6xl w-full mx-auto text-center text-xs text-slate-500 py-6 mt-auto">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>

      <BottomNav />
    </div>
  );
};
