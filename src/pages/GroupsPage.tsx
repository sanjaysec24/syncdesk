import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import {
  deskService,
  groupService,
  membershipService
} from '../services';
import { DESK_CATEGORIES } from '../services/deskService';
import { GroupTeam } from '../types';
import {
  filterGroupsForDesk,
  getGroupParentDeskId,
  isGroupActiveWorkspace,
  isGroupApproved,
  isSafeExternalUrl
} from '../utils/groupGovernance';
import { sanitizeCloudinaryFolder } from '../utils/cloudinaryMedia';
import { formatFirestoreErrorMessage } from '../utils/firestoreError';
import { resolveUserDisplayName } from '../utils/userDisplayName';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { CoverBanner } from '../components/common/CoverBanner';
import { ImageUploadField } from '../components/common/ImageUploadField';
import { GroupAvatarBadge } from '../components/groups/GroupAvatarBadge';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Code,
  Layers,
  Lock,
  MapPin,
  Plus,
  Search,
  Users,
  X
} from 'lucide-react';

export const GroupsPage: React.FC = () => {
  const { deskId } = useParams<{ deskId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser, verifiedAdminTier, addGroup } = useApp();
  const navigate = useNavigate();

  const activeUid = auth.currentUser?.uid || currentUser.id;
  const isAdmin = currentUser.role === 'admin' && Boolean(verifiedAdminTier);

  const [allGroups, setAllGroups] = useState<GroupTeam[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupsError, setGroupsError] = useState('');

  const [officialDesks, setOfficialDesks] = useState<GroupTeam[]>([]);
  const [desksLoaded, setDesksLoaded] = useState(false);
  const [activeDeskIds, setActiveDeskIds] = useState<string[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [selectedDeskId, setSelectedDeskId] = useState<string>(deskId || '');

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [purpose, setPurpose] = useState('');
  const [category, setCategory] = useState<GroupTeam['category']>('AICTE Idea Lab');
  const [room, setRoom] = useState('');
  const [meetingTime, setMeetingTime] = useState('');
  const [joiningPolicy, setJoiningPolicy] = useState<'open' | 'approval' | 'restricted'>('approval');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarPublicId, setAvatarPublicId] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [coverImagePublicId, setCoverImagePublicId] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const unsubDesks = deskService.subscribeToOfficialDesks(
      desks => {
        setOfficialDesks(desks);
        setDesksLoaded(true);
      },
      () => setDesksLoaded(true)
    );

    const unsubMemberships = membershipService.subscribeToUserDeskMemberships(
      activeUid,
      state => {
        setActiveDeskIds(state.activeDeskIds);
        setMembershipsLoaded(true);
      },
      () => setMembershipsLoaded(true)
    );

    return () => {
      unsubDesks();
      unsubMemberships();
    };
  }, [activeUid]);

  const joinedDesks = useMemo(() => {
    if (isAdmin) return officialDesks;
    return officialDesks.filter(
      d =>
        activeDeskIds.includes(d.id) ||
        d.leaderId === activeUid ||
        (Array.isArray(d.members) && d.members.includes(activeUid))
    );
  }, [officialDesks, activeDeskIds, activeUid, isAdmin]);

  useEffect(() => {
    if (deskId) {
      setSelectedDeskId(deskId);
      return;
    }
    if (!selectedDeskId && joinedDesks.length > 0) {
      setSelectedDeskId(joinedDesks[0].id);
    }
  }, [deskId, joinedDesks, selectedDeskId]);

  const effectiveDeskId = deskId || selectedDeskId;
  const activeDesk = useMemo(
    () => officialDesks.find(d => d.id === effectiveDeskId) || null,
    [officialDesks, effectiveDeskId]
  );

  const hasParentDeskAccess = useMemo(() => {
    if (!effectiveDeskId) return false;
    if (isAdmin) return true;
    return Boolean(
      activeDesk &&
        (activeDeskIds.includes(activeDesk.id) ||
          activeDesk.leaderId === activeUid ||
          (Array.isArray(activeDesk.members) && activeDesk.members.includes(activeUid)))
    );
  }, [effectiveDeskId, isAdmin, activeDesk, activeDeskIds, activeUid]);

  useEffect(() => {
    if (!effectiveDeskId) {
      setAllGroups([]);
      setGroupsLoading(false);
      return;
    }

    if (!isAdmin && (!desksLoaded || !membershipsLoaded)) {
      setGroupsLoading(true);
      return;
    }

    if (!isAdmin && !hasParentDeskAccess) {
      setAllGroups([]);
      setGroupsLoading(false);
      setGroupsError('');
      return;
    }

    setGroupsLoading(true);
    setGroupsError('');
    const unsub = groupService.subscribeToDeskGroups(
      effectiveDeskId,
      list => {
        setAllGroups(list);
        setGroupsLoading(false);
      },
      err => {
        setGroupsError(
          formatFirestoreErrorMessage(err, 'Unable to load groups for this Desk.')
        );
        setGroupsLoading(false);
      },
      {
        isAdmin,
        viewerUid: activeUid
      }
    );

    return () => unsub();
  }, [effectiveDeskId, isAdmin, desksLoaded, membershipsLoaded, hasParentDeskAccess, activeUid]);

  useEffect(() => {
    if (searchParams.get('create') === '1' && hasParentDeskAccess && activeDesk) {
      setShowCreateModal(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('create');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, hasParentDeskAccess, activeDesk, setSearchParams]);

  const deskGroups = useMemo(
    () =>
      filterGroupsForDesk(allGroups, effectiveDeskId, activeUid, {
        includeRejectedForCreator: true,
        isAdmin
      }),
    [allGroups, effectiveDeskId, activeUid, isAdmin]
  );

  const totalGroupsCount = deskGroups.length;
  const totalGroupMembers = deskGroups.reduce(
    (acc, g) => acc + (g.membersCount || g.members?.length || 0),
    0
  );
  const activeGroupsCount = deskGroups.filter(isGroupActiveWorkspace).length;
  const projectTeamsCount = deskGroups.filter(
    g => g.category === 'Capstone Project' || g.category === 'AICTE Idea Lab'
  ).length;

  const filteredGroups = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return deskGroups
      .filter(g => {
        const matchesSearch =
          !q ||
          (g.name || '').toLowerCase().includes(q) ||
          (g.description || '').toLowerCase().includes(q) ||
          (g.purpose || '').toLowerCase().includes(q);
        const matchesCat = categoryFilter === 'all' || g.category === categoryFilter;
        return matchesSearch && matchesCat;
      })
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [deskGroups, searchTerm, categoryFilter]);

  const uploadingAnyImage = uploadingAvatar || uploadingCover;

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating || uploadingAnyImage) return;
    setCreateError('');

    if (!effectiveDeskId || !activeDesk || !hasParentDeskAccess) {
      setCreateError('You must be an active member of this Desk to create a group.');
      return;
    }
    if (!name.trim()) {
      setCreateError('Group name is required.');
      return;
    }
    if (!description.trim()) {
      setCreateError('Description is required.');
      return;
    }
    if (avatarUrl.trim() && !isSafeExternalUrl(avatarUrl)) {
      setCreateError('Group thumbnail URL must start with https:// or /.');
      return;
    }
    if (coverImageUrl.trim() && !isSafeExternalUrl(coverImageUrl)) {
      setCreateError('Group cover banner URL must start with https:// or /.');
      return;
    }

    const newGroup: GroupTeam = {
      id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      description: description.trim(),
      purpose: purpose.trim(),
      category,
      leaderId: activeUid,
      createdBy: activeUid,
      membersCount: 1,
      meetingTime: meetingTime.trim() || 'Schedule TBD',
      room: room.trim() || activeDesk.room || 'Desk Workspace',
      deskId: effectiveDeskId,
      parentDeskId: effectiveDeskId,
      joiningPolicy,
      allowMemberInvites: false,
      visibility: 'desk',
      groupStatus: 'pending',
      status: 'active',
      isActive: true,
      avatar: avatarUrl.trim(),
      avatarPublicId: avatarPublicId.trim(),
      coverImage: coverImageUrl.trim(),
      coverImagePublicId: coverImagePublicId.trim(),
      members: [activeUid]
    };

    setCreating(true);
    try {
      await groupService.createGroup(newGroup, activeUid, {
        uid: activeUid,
        name: resolveUserDisplayName(currentUser, 'User'),
        avatar: currentUser.avatar,
        isAdmin
      });
      addGroup(newGroup);
      setName('');
      setDescription('');
      setPurpose('');
      setRoom('');
      setMeetingTime('');
      setAvatarUrl('');
      setAvatarPublicId('');
      setCoverImageUrl('');
      setCoverImagePublicId('');
      setJoiningPolicy('approval');
      setShowCreateModal(false);
      setStatusBanner({
        type: 'success',
        text: `"${newGroup.name}" submitted for Admin approval inside ${activeDesk.name}. You can open it immediately as Group Leader.`
      });
    } catch (err: any) {
      setCreateError(err?.message || 'Unable to submit group request.');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenGroup = (group: GroupTeam) => {
    const parentId = getGroupParentDeskId(group) || effectiveDeskId;
    if (parentId) {
      navigate(`/desks/${parentId}/groups/${group.id}`);
    } else {
      navigate(`/groups/${group.id}`);
    }
  };

  if (deskId && (!desksLoaded || !membershipsLoaded)) {
    return (
      <div className="min-h-screen bg-[#F6F5FB] flex items-center justify-center p-4 font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 max-w-sm w-full">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-bold text-slate-700">Loading Desk Groups...</p>
        </div>
      </div>
    );
  }

  if (deskId && (!activeDesk || !hasParentDeskAccess)) {
    return (
      <div className="min-h-screen bg-[#F6F5FB] font-['Plus_Jakarta_Sans',sans-serif] pb-24 md:pb-12">
        <Header />
        <main className="max-w-xl mx-auto px-4 py-12">
          <div className="bg-white rounded-[28px] border border-slate-200 shadow-lg p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-black text-[#14264B]">
              {!activeDesk ? 'Desk Not Found or Inactive' : 'Desk Membership Required'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {!activeDesk
                ? 'This official Desk does not exist or is no longer active.'
                : `You must be an active member of ${activeDesk.name} before accessing its Groups & Teams.`}
            </p>
            <button
              type="button"
              onClick={() => navigate(currentUser.role === 'faculty' ? '/faculty' : '/student/dashboard')}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
            >
              Back to My Desks
            </button>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F5FB] font-['Plus_Jakarta_Sans',sans-serif] pb-24 md:pb-12">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <BackButton
          fallbackPath={effectiveDeskId ? `/desk/${effectiveDeskId}` : '/workspace'}
          onBeforeNavigate={() => {
            if (showCreateModal) {
              setShowCreateModal(false);
              return true;
            }
          }}
        />

        {/* Breadcrumb & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-400">
              <span>My Desks</span>
              <span>/</span>
              <span className="text-blue-600">{activeDesk?.name || 'Select Desk'}</span>
              <span>/</span>
              <span className="text-slate-800">Groups & Teams</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#101B43] tracking-tight">
              {activeDesk ? `${activeDesk.name} — Groups & Teams` : 'Groups & Teams Directory'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Scoped sub-groups, project squads, and real-time availability within this Desk.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!deskId && joinedDesks.length > 0 && (
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-2xl px-3 py-2">
                <Building2 className="w-4 h-4 text-[#2563EB] shrink-0" />
                <select
                  aria-label="Select parent Desk"
                  value={effectiveDeskId}
                  onChange={e => setSelectedDeskId(e.target.value)}
                  className="bg-transparent text-xs font-extrabold text-slate-800 focus:outline-none cursor-pointer"
                >
                  {joinedDesks.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {hasParentDeskAccess && activeDesk && (
              <button
                type="button"
                onClick={() => {
                  setCreateError('');
                  setShowCreateModal(true);
                }}
                className="px-5 py-2.5 rounded-2xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-blue-500/25 transition-all flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Group</span>
              </button>
            )}
          </div>
        </div>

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

        {/* Desk-Scoped Statistics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-3xl p-6 shadow-2xs border border-slate-200/80 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                Desk Groups
              </span>
              <h3 className="text-3xl font-black text-slate-900 tabular-nums">
                {groupsLoading ? '—' : totalGroupsCount}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Layers className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 shadow-2xs border border-slate-200/80 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                Group Memberships
              </span>
              <h3 className="text-3xl font-black text-slate-900 tabular-nums">
                {groupsLoading ? '—' : totalGroupMembers}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <Users className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 shadow-2xs border border-slate-200/80 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                Active Groups
              </span>
              <h3 className="text-3xl font-black text-emerald-600 tabular-nums">
                {groupsLoading ? '—' : activeGroupsCount}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 shadow-2xs border border-slate-200/80 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                Project Squads
              </span>
              <h3 className="text-3xl font-black text-slate-900 tabular-nums">
                {groupsLoading ? '—' : projectTeamsCount}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <Code className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-2xs border border-slate-200/80 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-96">
            <Search className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search groups by name or purpose..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-11 pr-4 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <select
              aria-label="Filter groups by category"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-xs font-extrabold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Categories</option>
              {DESK_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {groupsError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{groupsError}</span>
          </div>
        )}

        {/* Groups Grid */}
        {!effectiveDeskId && desksLoaded && membershipsLoaded ? (
          <div className="bg-white rounded-[28px] p-12 text-center border border-slate-200 space-y-3">
            <Building2 className="w-10 h-10 text-blue-600 mx-auto" />
            <h3 className="text-base font-black text-[#101B43]">Join an Official Desk First</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Every group lives inside an official Desk. Join a Desk from your dashboard to explore or create groups.
            </p>
          </div>
        ) : groupsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="h-56 rounded-[24px] bg-white border border-slate-200/80 animate-pulse" />
            <div className="h-56 rounded-[24px] bg-white border border-slate-200/80 animate-pulse" />
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="bg-white rounded-[28px] p-12 text-center border border-slate-200 space-y-3">
            <Layers className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-black text-[#101B43]">
              {searchTerm.trim() || categoryFilter !== 'all'
                ? 'No matching groups in this Desk'
                : `No groups in ${activeDesk?.name || 'this Desk'} yet`}
            </h3>
            <p className="text-xs text-slate-500">
              {hasParentDeskAccess
                ? 'Create the first project squad or working group inside this Desk.'
                : 'Approved groups in this Desk will appear here.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {filteredGroups.map(group => {
              const isPending = group.groupStatus === 'pending';
              const isRejected = group.groupStatus === 'rejected';
              const isSuspended = group.isSuspended || group.status === 'suspended';
              const isArchived = group.status === 'archived';
              const isMember = group.members?.includes(activeUid);
              const isLeader = group.leaderId === activeUid;
              const approvedAndActive = isGroupApproved(group) && !isSuspended && !isArchived;

              return (
                <div
                  key={group.id}
                  onClick={() => handleOpenGroup(group)}
                  className="bg-white rounded-[24px] overflow-hidden shadow-sm border border-slate-200/80 hover:border-blue-300 transition-all flex flex-col justify-between group cursor-pointer"
                >
                  <CoverBanner
                    src={group.coverImage}
                    alt={`${group.name} cover banner`}
                    heightClass="h-24"
                  />
                  <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-4 min-w-0">
                        <GroupAvatarBadge
                          name={group.name}
                          avatar={group.avatar}
                          category={group.category}
                          sizeClass="w-16 h-16"
                          iconClass="w-7 h-7"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-extrabold uppercase tracking-wider text-[10px] border border-blue-100">
                              {group.category}
                            </span>
                            {isPending && (
                              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 font-extrabold text-[10px] border border-amber-200">
                                Pending Approval
                              </span>
                            )}
                            {isRejected && (
                              <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 font-extrabold text-[10px] border border-rose-200">
                                Rejected
                              </span>
                            )}
                            {isSuspended && (
                              <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 font-extrabold text-[10px] border border-rose-200">
                                Suspended
                              </span>
                            )}
                            {isArchived && !isRejected && (
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-extrabold text-[10px] border border-slate-200">
                                Archived
                              </span>
                            )}
                            {isLeader && (
                              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 font-extrabold text-[10px] border border-amber-200">
                                Leader
                              </span>
                            )}
                            {!isLeader && isMember && (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-extrabold text-[10px] border border-emerald-200">
                                Joined
                              </span>
                            )}
                          </div>
                          <h3 className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 group-hover:text-blue-600 transition-colors truncate">
                            {group.name}
                          </h3>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-2">
                      {group.description}
                    </p>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 p-2.5 rounded-2xl border border-slate-100 min-w-0">
                        <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                        <span className="truncate">{group.meetingTime || 'Schedule TBD'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 p-2.5 rounded-2xl border border-slate-100 min-w-0">
                        <MapPin className="w-4 h-4 text-purple-600 shrink-0" />
                        <span className="truncate">{group.room || 'Desk Workspace'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                      <Users className="w-4 h-4 text-blue-600" />
                      <span>
                        {group.membersCount || group.members?.length || 0}{' '}
                        {(group.membersCount || group.members?.length || 0) === 1
                          ? 'Member'
                          : 'Members'}
                      </span>
                      {approvedAndActive && group.joiningPolicy && (
                        <span className="text-[10px] font-bold text-slate-400 capitalize">
                          • {group.joiningPolicy}
                        </span>
                      )}
                    </div>

                    <span className="px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-extrabold text-xs transition-colors flex items-center gap-1.5">
                      <span>Open Group</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Create Group Modal */}
        {showCreateModal && activeDesk && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => !creating && setShowCreateModal(false)}
          >
            <div
              className="bg-white rounded-[28px] shadow-2xl border border-slate-100 max-w-lg w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[10px] font-extrabold text-blue-600 uppercase tracking-wider">
                    Parent Desk: {activeDesk.name}
                  </span>
                  <h3 className="text-xl font-black text-slate-900">Create New Group / Team</h3>
                </div>
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setShowCreateModal(false)}
                  className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {createError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <form onSubmit={handleCreateGroup} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Group Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="e.g. AI Autonomous Drone Squad"
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={e => setCategory(e.target.value as GroupTeam['category'])}
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-semibold text-slate-900 cursor-pointer"
                    >
                      {DESK_CATEGORIES.map(cat => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                      Joining Policy
                    </label>
                    <select
                      value={joiningPolicy}
                      onChange={e =>
                        setJoiningPolicy(e.target.value as 'open' | 'approval' | 'restricted')
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-semibold text-slate-900 cursor-pointer"
                    >
                      <option value="approval">Leader Adds / Approval</option>
                      <option value="open">Open to Desk Members</option>
                      <option value="restricted">Restricted (Invite Only)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                      Meeting Time
                    </label>
                    <input
                      type="text"
                      value={meetingTime}
                      onChange={e => setMeetingTime(e.target.value)}
                      placeholder="e.g. Thursdays 03:00 PM"
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-semibold text-slate-900"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                      Room / Lab
                    </label>
                    <input
                      type="text"
                      value={room}
                      onChange={e => setRoom(e.target.value)}
                      placeholder={activeDesk.room || 'e.g. Idea Lab Pod 2'}
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-semibold text-slate-900"
                    />
                  </div>
                </div>

                {/* Group Thumbnail & Cover Image (Cloudinary or HTTPS URL) */}
                <ImageUploadField
                  label="Group Thumbnail / Avatar (Optional)"
                  helperText="Displayed on group cards and sidebar items."
                  variant="thumbnail"
                  folder={`desks/${sanitizeCloudinaryFolder(effectiveDeskId || 'general', 'general')}/groups/avatar`}
                  value={{ url: avatarUrl, publicId: avatarPublicId }}
                  disabled={creating}
                  urlPlaceholder="Optional https:// thumbnail URL"
                  fallbackNode={
                    <GroupAvatarBadge
                      name={name || 'New Group'}
                      avatar=""
                      category={category}
                      sizeClass="w-14 h-14"
                      iconClass="w-6 h-6"
                    />
                  }
                  onChange={next => {
                    setCreateError('');
                    setAvatarUrl(next.url);
                    setAvatarPublicId(next.publicId || '');
                  }}
                  onUploadStateChange={setUploadingAvatar}
                />

                <ImageUploadField
                  label="Group Cover / Banner Image (Optional)"
                  helperText="Displayed at the top of group cards and the group workspace."
                  variant="cover"
                  folder={`desks/${sanitizeCloudinaryFolder(effectiveDeskId || 'general', 'general')}/groups/cover`}
                  value={{ url: coverImageUrl, publicId: coverImagePublicId }}
                  disabled={creating}
                  urlPlaceholder="Optional https:// cover banner URL"
                  onChange={next => {
                    setCreateError('');
                    setCoverImageUrl(next.url);
                    setCoverImagePublicId(next.publicId || '');
                  }}
                  onUploadStateChange={setUploadingCover}
                />

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Purpose / Objective
                  </label>
                  <input
                    type="text"
                    value={purpose}
                    onChange={e => setPurpose(e.target.value)}
                    placeholder="e.g. Build edge AI vision models for robotic navigation"
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-semibold text-slate-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Description *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="Describe the objective and activities of this team..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-semibold text-slate-900"
                  />
                </div>

                <p className="text-[11px] text-slate-600 bg-blue-50/70 p-3 rounded-xl border border-blue-100">
                  You will automatically become the <strong>Group Leader</strong>. New groups require Administrator approval before becoming active for all members of {activeDesk.name}.
                </p>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={creating}
                    onClick={() => setShowCreateModal(false)}
                    className="px-5 py-3 rounded-2xl bg-slate-100 text-slate-700 font-extrabold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating || uploadingAnyImage}
                    className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-lg shadow-blue-500/25 cursor-pointer disabled:opacity-50"
                  >
                    {uploadingAnyImage
                      ? 'Uploading Image...'
                      : creating
                      ? 'Submitting...'
                      : 'Submit for Approval'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
};
