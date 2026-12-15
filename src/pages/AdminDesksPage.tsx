import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Layers,
  Lock,
  MoreVertical,
  PauseCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  UserMinus,
  Users,
  X
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { auth, db } from '../lib/firebase';
import { optimizeCloudinaryImageUrl } from '../utils/cloudinaryMedia';
import {
  AdminActor,
  DESK_CATEGORIES,
  DeskFormPayload,
  DeskMemberBreakdown,
  deskService,
  getFeaturedOrderValue,
  isActiveOfficialDesk,
  isExplicitlyFeaturedOfficialDesk,
  isSoftDeletedDesk
} from '../services/deskService';
import { membershipService } from '../services/membershipService';
import { GroupTeam, Role, User } from '../types';
import { formatMembershipTimestamp } from '../utils/membershipAdmin';
import { buildMemberProfilePath } from '../utils/memberProfile';
import { getDisplayNameInitials, resolveUserDisplayName } from '../utils/userDisplayName';
import { AdminLayout } from '../components/admin/AdminLayout';
import { DeskIconBadge } from '../components/admin/DeskIconBadge';
import { DeskFormModal } from '../components/admin/DeskFormModal';
import { FeaturedOrderModal } from '../components/admin/FeaturedOrderModal';
import { DeskConfirmActionType, DeskConfirmDialog } from '../components/admin/DeskConfirmDialog';

type StatusFilter = 'all' | 'active' | 'inactive' | 'archived';
type PolicyFilter = 'all' | 'open' | 'approval' | 'restricted';
type FeaturedFilter = 'all' | 'featured' | 'not_featured';
type SortOrder = 'newest' | 'oldest';

const formatDeskDate = (isoString?: string): string => {
  if (!isoString) return '—';
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

const toCreatedMillis = (isoString?: string): number => {
  if (!isoString) return 0;
  const ms = Date.parse(isoString);
  return Number.isNaN(ms) ? 0 : ms;
};

const getPolicyMeta = (policy?: GroupTeam['joiningPolicy']) => {
  if (policy === 'approval') {
    return {
      label: 'Approval Required',
      textClass: 'text-amber-700',
      subLabel: 'Admin review'
    };
  }
  if (policy === 'restricted') {
    return {
      label: 'Restricted',
      textClass: 'text-rose-700',
      subLabel: 'No public joins'
    };
  }
  return {
    label: 'Open',
    textClass: 'text-emerald-700',
    subLabel: 'Direct join'
  };
};

export const AdminDesksPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser } = useApp();

  const [allDesks, setAllDesks] = useState<GroupTeam[]>([]);
  const [loadingDesks, setLoadingDesks] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [memberStatsByDeskId, setMemberStatsByDeskId] = useState<Record<string, DeskMemberBreakdown>>({});
  const [memberStatsError, setMemberStatsError] = useState<string | null>(null);
  const [subscriptionNonce, setSubscriptionNonce] = useState(0);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [policyFilter, setPolicyFilter] = useState<PolicyFilter>('all');
  const [featuredFilter, setFeaturedFilter] = useState<FeaturedFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');

  // Modals & action feedback
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingDesk, setEditingDesk] = useState<GroupTeam | null>(null);
  const [featuredModalOpen, setFeaturedModalOpen] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    actionType: DeskConfirmActionType | null;
    desk: GroupTeam | null;
  }>({ open: false, actionType: null, desk: null });
  const [confirmProcessing, setConfirmProcessing] = useState(false);

  const [openMenuDeskId, setOpenMenuDeskId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  // Desk Members Drawer state
  const [membersDrawerDesk, setMembersDrawerDesk] = useState<GroupTeam | null>(null);
  const [usersById, setUsersById] = useState<Map<string, User>>(new Map());
  const [drawerMemberDocs, setDrawerMemberDocs] = useState<
    Array<{ uid: string; role: Role; status?: unknown; joinedAt?: unknown }>
  >([]);
  const [removingMemberUid, setRemovingMemberUid] = useState<string | null>(null);
  const [confirmRemoveMemberUid, setConfirmRemoveMemberUid] = useState<string | null>(null);

  const actor: AdminActor = {
    uid: auth.currentUser?.uid || currentUser.id,
    name: resolveUserDisplayName(currentUser, 'Administrator'),
    avatar: currentUser.avatar || ''
  };

  useEffect(() => {
    setLoadingDesks(true);
    setLoadError(null);
    setMemberStatsError(null);

    const unsubDesks = deskService.subscribeToAllDesksAdmin(
      desks => {
        setAllDesks(desks);
        setLoadingDesks(false);
        setLoadError(null);
      },
      err => {
        setLoadError(err.message || 'Unable to load official desks from Firestore.');
        setLoadingDesks(false);
      }
    );

    const unsubMembers = deskService.subscribeToAccurateDeskMemberStats(
      stats => {
        setMemberStatsByDeskId(stats);
        setMemberStatsError(null);
      },
      err => {
        setMemberStatsError(err.message || 'Unable to compute live membership counts.');
      }
    );

    return () => {
      unsubDesks();
      unsubMembers();
    };
  }, [subscriptionNonce]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (openMenuDeskId && menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        setOpenMenuDeskId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openMenuDeskId]);

  useEffect(() => {
    if (!membersDrawerDesk) return;

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      snapshot => {
        const map = new Map<string, User>();
        snapshot.docs.forEach(d => {
          const data = d.data() as User;
          if (data.isDeleted === true || Boolean(data.deletedAt)) return;
          map.set(d.id, { ...data, id: d.id });
        });
        setUsersById(map);
      },
      err => {
        console.warn('[AdminDesks] Unable to load users for member drawer:', err);
      }
    );

    const unsubMembers = onSnapshot(
      collection(db, 'deskMembers'),
      snapshot => {
        const entries: Array<{ uid: string; role: Role; status?: unknown; joinedAt?: unknown }> = [];
        snapshot.docs.forEach(d => {
          const data = d.data();
          if (String(data.deskId || '') !== membersDrawerDesk.id) return;
          entries.push({
            uid: String(data.uid || ''),
            role: data.role === 'faculty' || data.role === 'admin' ? data.role : 'student',
            status: data.status,
            joinedAt: data.joinedAt
          });
        });
        setDrawerMemberDocs(entries);
      },
      err => {
        console.warn('[AdminDesks] Unable to load deskMembers for drawer:', err);
      }
    );

    return () => {
      unsubUsers();
      unsubMembers();
    };
  }, [membersDrawerDesk?.id]);

  const activeDrawerDesk = useMemo(() => {
    if (!membersDrawerDesk) return null;
    return allDesks.find(d => d.id === membersDrawerDesk.id) || membersDrawerDesk;
  }, [allDesks, membersDrawerDesk]);

  const drawerActiveMembers = useMemo(() => {
    if (!activeDrawerDesk) return [];
    const seen = new Map<string, { uid: string; user: User; role: Role; joinedAt?: unknown }>();
    const blockedUids = new Set<string>();

    drawerMemberDocs.forEach(entry => {
      if (!entry.uid) return;
      if (entry.status === 'pending' || entry.status === 'rejected') {
        blockedUids.add(entry.uid);
        return;
      }
      const user = usersById.get(entry.uid);
      if (!user) return;
      seen.set(entry.uid, {
        uid: entry.uid,
        user,
        role: user.role || entry.role,
        joinedAt: entry.joinedAt
      });
    });

    if (Array.isArray(activeDrawerDesk.members)) {
      activeDrawerDesk.members.forEach(uid => {
        if (!uid || blockedUids.has(uid) || seen.has(uid)) return;
        const user = usersById.get(uid);
        if (!user) return;
        seen.set(uid, {
          uid,
          user,
          role: user.role || 'student'
        });
      });
    }

    return Array.from(seen.values()).sort((a, b) =>
      resolveUserDisplayName(a.user, 'User').localeCompare(resolveUserDisplayName(b.user, 'User'))
    );
  }, [activeDrawerDesk, drawerMemberDocs, usersById]);

  const { nonDeletedDesks, activeDesks, inactiveDesks, archivedDesks, featuredActiveDesks } = useMemo(() => {
    const nonDeleted: GroupTeam[] = [];
    const active: GroupTeam[] = [];
    const inactive: GroupTeam[] = [];
    const archived: GroupTeam[] = [];
    const featuredActive: GroupTeam[] = [];

    allDesks.forEach(desk => {
      if (isSoftDeletedDesk(desk)) {
        archived.push(desk);
        return;
      }
      nonDeleted.push(desk);
      if (isActiveOfficialDesk(desk)) {
        active.push(desk);
        if (isExplicitlyFeaturedOfficialDesk(desk)) {
          featuredActive.push(desk);
        }
      } else {
        inactive.push(desk);
      }
    });

    return {
      nonDeletedDesks: nonDeleted,
      activeDesks: active,
      inactiveDesks: inactive,
      archivedDesks: archived,
      featuredActiveDesks: featuredActive.sort((a, b) => getFeaturedOrderValue(a) - getFeaturedOrderValue(b))
    };
  }, [allDesks]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(DESK_CATEGORIES);
    allDesks.forEach(d => {
      if (d.category) set.add(d.category);
    });
    return Array.from(set);
  }, [allDesks]);

  const suggestedFeaturedOrder = useMemo(() => {
    if (featuredActiveDesks.length === 0) return 1;
    const maxOrder = featuredActiveDesks.reduce((max, desk) => {
      const orderVal =
        typeof desk.featuredOrder === 'number' && Number.isFinite(desk.featuredOrder)
          ? desk.featuredOrder
          : typeof desk.featuredRank === 'number' && Number.isFinite(desk.featuredRank)
          ? desk.featuredRank
          : 0;
      return Math.max(max, orderVal);
    }, 0);
    return maxOrder + 1;
  }, [featuredActiveDesks]);

  const filteredDesks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return [...allDesks]
      .filter(desk => {
        const deleted = isSoftDeletedDesk(desk);
        const active = isActiveOfficialDesk(desk);
        const featured = isExplicitlyFeaturedOfficialDesk(desk);
        const policy = desk.joiningPolicy || 'open';

        if (statusFilter === 'archived') {
          if (!deleted) return false;
        } else {
          if (deleted) return false;
          if (statusFilter === 'active' && !active) return false;
          if (statusFilter === 'inactive' && active) return false;
        }

        if (q && !(desk.name || '').toLowerCase().includes(q)) {
          return false;
        }
        if (categoryFilter !== 'all' && desk.category !== categoryFilter) {
          return false;
        }
        if (policyFilter !== 'all' && policy !== policyFilter) {
          return false;
        }
        if (featuredFilter === 'featured' && !featured) {
          return false;
        }
        if (featuredFilter === 'not_featured' && featured) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const diff = toCreatedMillis(a.createdAt) - toCreatedMillis(b.createdAt);
        return sortOrder === 'newest' ? -diff : diff;
      });
  }, [allDesks, searchQuery, categoryFilter, statusFilter, policyFilter, featuredFilter, sortOrder]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    policyFilter !== 'all' ||
    featuredFilter !== 'all' ||
    sortOrder !== 'newest';

  const clearFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setStatusFilter('all');
    setPolicyFilter('all');
    setFeaturedFilter('all');
    setSortOrder('newest');
  };

  const openCreateModal = () => {
    setActionBanner(null);
    setFormMode('create');
    setEditingDesk(null);
    setFormOpen(true);
  };

  const openEditModal = (desk: GroupTeam) => {
    setOpenMenuDeskId(null);
    setActionBanner(null);
    setFormMode('edit');
    setEditingDesk(desk);
    setFormOpen(true);
  };

  const handleSaveDeskForm = async (payload: DeskFormPayload) => {
    if (formMode === 'create') {
      const created = await deskService.createOfficialDesk(payload, actor);
      setFormOpen(false);
      setActionBanner({
        type: 'success',
        text: `Created "${created.name}" in the shared official catalog.`
      });
    } else if (editingDesk) {
      await deskService.updateOfficialDesk(editingDesk, payload, actor);
      setFormOpen(false);
      setEditingDesk(null);
      setActionBanner({
        type: 'success',
        text: `Updated "${payload.name}" while preserving all existing memberships and history.`
      });
    }
  };

  const handleToggleFeaturedQuick = async (desk: GroupTeam) => {
    setOpenMenuDeskId(null);
    setActionBanner(null);
    const currentlyFeatured = isExplicitlyFeaturedOfficialDesk(desk);
    try {
      await deskService.setDeskFeaturedConfig(
        desk,
        !currentlyFeatured,
        !currentlyFeatured ? suggestedFeaturedOrder : null,
        actor
      );
      setActionBanner({
        type: 'success',
        text: !currentlyFeatured
          ? `Marked "${desk.name}" as Featured (#${suggestedFeaturedOrder}).`
          : `Removed "${desk.name}" from Featured desks.`
      });
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'Unable to update featured status.'
      });
    }
  };

  const handleSaveFeaturedOrder = async (items: Array<{ desk: GroupTeam; featuredOrder: number }>) => {
    await deskService.reorderFeaturedDesks(items, actor);
    setActionBanner({
      type: 'success',
      text: 'Updated featured display order across the official desk catalog.'
    });
  };

  const openConfirmAction = (actionType: DeskConfirmActionType, desk: GroupTeam) => {
    setOpenMenuDeskId(null);
    setActionBanner(null);
    setConfirmState({ open: true, actionType, desk });
  };

  const handleConfirmAction = async () => {
    if (!confirmState.desk || !confirmState.actionType || confirmProcessing) return;
    setConfirmProcessing(true);
    const { desk, actionType } = confirmState;

    try {
      if (actionType === 'soft_delete') {
        await deskService.softDeleteDesk(desk, actor);
        setActionBanner({
          type: 'success',
          text: `Archived "${desk.name}". All memberships and workspace history remain preserved.`
        });
      } else if (actionType === 'restore') {
        await deskService.restoreDesk(desk, actor);
        setActionBanner({
          type: 'success',
          text: `Restored "${desk.name}" from archive.`
        });
      } else if (actionType === 'deactivate') {
        await deskService.setDeskActiveStatus(desk, false, actor);
        setActionBanner({
          type: 'success',
          text: `Deactivated "${desk.name}". Hidden from discovery while preserving memberships.`
        });
      } else if (actionType === 'activate') {
        await deskService.setDeskActiveStatus(desk, true, actor);
        setActionBanner({
          type: 'success',
          text: `Activated "${desk.name}". Eligible users can now discover this workspace.`
        });
      }
      setConfirmState({ open: false, actionType: null, desk: null });
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'Unable to complete the requested desk operation.'
      });
      setConfirmState({ open: false, actionType: null, desk: null });
    } finally {
      setConfirmProcessing(false);
    }
  };

  const openMembersDrawer = (desk: GroupTeam) => {
    setOpenMenuDeskId(null);
    setConfirmRemoveMemberUid(null);
    setMembersDrawerDesk(desk);
  };

  const handleRemoveDeskMember = async (uid: string, userName: string) => {
    if (!activeDrawerDesk || removingMemberUid) return;
    setRemovingMemberUid(uid);
    setActionBanner(null);

    try {
      await membershipService.removeDeskMemberByAdmin({
        deskId: activeDrawerDesk.id,
        deskName: activeDrawerDesk.name,
        uid,
        userName,
        adminUid: actor.uid,
        adminName: actor.name
      });
      setConfirmRemoveMemberUid(null);
      setActionBanner({
        type: 'success',
        text: `Removed ${userName} from "${activeDrawerDesk.name}".`
      });
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'Unable to remove desk member.'
      });
    } finally {
      setRemovingMemberUid(null);
    }
  };

  const renderMemberStat = (desk: GroupTeam) => {
    if (memberStatsError) {
      return <span className="text-xs font-semibold text-rose-600">Unavailable</span>;
    }
    const stat = memberStatsByDeskId[desk.id];
    const total = stat?.total ?? 0;
    return (
      <button
        type="button"
        onClick={() => openMembersDrawer(desk)}
        className="text-left group cursor-pointer rounded-lg px-2 py-1 -mx-2 -my-1 hover:bg-blue-50 transition-colors tabular-nums"
        title="View & manage desk members"
      >
        <div className="text-sm font-extrabold text-[#14264B] group-hover:text-[#2563EB] flex items-center gap-1.5">
          <span>{total}</span>
          <Users className="w-3.5 h-3.5 text-[#2563EB]" />
        </div>
        <div className="text-[11px] text-slate-500">
          {stat ? `${stat.students}S · ${stat.faculty}F` : 'View members'}
        </div>
      </button>
    );
  };

  const renderStatusText = (desk: GroupTeam) => {
    const deleted = isSoftDeletedDesk(desk);
    const active = isActiveOfficialDesk(desk);
    const featured = isExplicitlyFeaturedOfficialDesk(desk);
    const orderVal = getFeaturedOrderValue(desk);

    if (deleted) {
      return (
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
            <Archive className="w-3.5 h-3.5 text-slate-500" />
            <span>Archived</span>
          </div>
          {desk.deletedAt && (
            <div className="text-[11px] text-slate-400 tabular-nums">
              {formatDeskDate(desk.deletedAt)}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-0.5">
        <div
          className={`inline-flex items-center gap-1.5 text-xs font-bold ${
            active ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          {active ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
          )}
          <span>{active ? 'Active' : 'Inactive'}</span>
        </div>

        <div className="text-[11px] text-slate-500">
          {featured ? (
            <span className="font-semibold text-[#2563EB] tabular-nums">
              Featured #{orderVal === Number.MAX_SAFE_INTEGER ? '—' : orderVal}
            </span>
          ) : (
            <span>Not featured</span>
          )}
        </div>
      </div>
    );
  };

  const renderRowMenu = (desk: GroupTeam) => {
    const deleted = isSoftDeletedDesk(desk);
    const active = isActiveOfficialDesk(desk);
    const featured = isExplicitlyFeaturedOfficialDesk(desk);
    const menuOpen = openMenuDeskId === desk.id;

    return (
      <div className="relative inline-flex items-center gap-1.5">
        {!deleted && (
          <button
            type="button"
            onClick={() => openEditModal(desk)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
        )}

        <div className="relative" ref={menuOpen ? menuContainerRef : undefined}>
          <button
            type="button"
            onClick={() => setOpenMenuDeskId(menuOpen ? null : desk.id)}
            aria-label={`More actions for ${desk.name}`}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1.5 w-52 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-30 text-left">
              {deleted ? (
                <button
                  type="button"
                  onClick={() => openConfirmAction('restore', desk)}
                  className="w-full px-3.5 py-2 text-xs font-bold text-[#2563EB] hover:bg-blue-50 flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Desk</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openEditModal(desk)}
                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Edit Desk Details</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openMembersDrawer(desk)}
                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>View & Manage Members</span>
                  </button>

                  <button
                    type="button"
                    disabled={!active}
                    onClick={() => handleToggleFeaturedQuick(desk)}
                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Star className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>{featured ? 'Remove Featured' : 'Mark as Featured'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openConfirmAction(active ? 'deactivate' : 'activate', desk)}
                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    {active ? (
                      <>
                        <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                        <span>Deactivate Desk</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Activate Desk</span>
                      </>
                    )}
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    onClick={() => openConfirmAction('soft_delete', desk)}
                    className="w-full px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Archive (Soft Delete)</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <AdminLayout
      title="Desk Management"
      subtitle="Create, organize and manage official institutional workspaces."
    >
      <div className="space-y-6">
        {/* Top Action Bar */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#14264B] tracking-tight">
              Official Institutional Desk Catalog
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Single shared Firestore <span className="font-semibold text-slate-800">/desks</span> catalog synced across Admin, Student Discovery, and Faculty Command Center.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setFeaturedModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Star className="w-4 h-4 text-[#2563EB]" />
              <span>Featured Order ({featuredActiveDesks.length})</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Desk</span>
            </button>
          </div>
        </section>

        {/* Live Desk Summary Cards */}
        <section aria-label="Desk statistics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'Total Desks',
              value: nonDeletedDesks.length,
              caption:
                archivedDesks.length > 0
                  ? `${archivedDesks.length} archived separately`
                  : 'Official catalog entries',
              icon: Layers,
              iconBg: 'bg-blue-50 text-[#2563EB]'
            },
            {
              label: 'Active Desks',
              value: activeDesks.length,
              caption: 'Visible in discovery',
              icon: CheckCircle2,
              iconBg: 'bg-emerald-50 text-emerald-600'
            },
            {
              label: 'Inactive Desks',
              value: inactiveDesks.length,
              caption: 'Paused from discovery',
              icon: Lock,
              iconBg: 'bg-amber-50 text-amber-600'
            },
            {
              label: 'Featured Desks',
              value: featuredActiveDesks.length,
              caption: 'Active & prioritized',
              icon: Star,
              iconBg: 'bg-indigo-50 text-indigo-600'
            }
          ].map(card => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {card.label}
                  </span>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                {loadError ? (
                  <div className="text-xs font-bold text-rose-600">Data unavailable</div>
                ) : loadingDesks ? (
                  <div className="h-8 w-16 rounded-lg bg-slate-100 animate-pulse" />
                ) : (
                  <div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#14264B] tabular-nums">
                      {card.value}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">{card.caption}</p>
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* Action & Error Banners */}
        {loadError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-bold flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => setSubscriptionNonce(n => n + 1)}
              className="px-3.5 py-2 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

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

        {/* Search, Filter & Sort Toolbar */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
            <div className="relative xl:col-span-2">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search by desk name..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-10 pr-3 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Categories</option>
              {categoryOptions.map(cat => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as StatusFilter)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">Status: Active & Inactive</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
              <option value="archived">Archived / Deleted ({archivedDesks.length})</option>
            </select>

            <select
              aria-label="Filter by joining policy"
              value={policyFilter}
              onChange={e => setPolicyFilter(e.target.value as PolicyFilter)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Joining Policies</option>
              <option value="open">Open</option>
              <option value="approval">Approval Required</option>
              <option value="restricted">Restricted</option>
            </select>

            <div className="flex items-center gap-2">
              <select
                aria-label="Filter by featured status"
                value={featuredFilter}
                onChange={e => setFeaturedFilter(e.target.value as FeaturedFilter)}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="all">All Featured</option>
                <option value="featured">Featured Only</option>
                <option value="not_featured">Not Featured</option>
              </select>

              <select
                aria-label="Sort desks"
                value={sortOrder}
                onChange={e => setSortOrder(e.target.value as SortOrder)}
                className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
            <span className="tabular-nums">
              Showing <span className="font-bold text-[#14264B]">{filteredDesks.length}</span>{' '}
              {statusFilter === 'archived' ? 'archived' : 'official'} desk
              {filteredDesks.length === 1 ? '' : 's'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        </section>

        {/* Desk Catalog Listing */}
        {loadingDesks ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
            {[0, 1, 2, 3].map(idx => (
              <div key={idx} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filteredDesks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              {statusFilter === 'archived' ? <Archive className="w-6 h-6" /> : <Layers className="w-6 h-6" />}
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-base font-extrabold text-[#14264B]">
                {statusFilter === 'archived'
                  ? 'No archived desks found'
                  : allDesks.length === 0
                  ? 'No official desks created yet'
                  : 'No desks match your current filters'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500">
                {statusFilter === 'archived'
                  ? 'Soft-deleted official desks will appear here with restore controls.'
                  : allDesks.length === 0
                  ? 'Create the first official desk to publish it to Students and Faculty.'
                  : 'Try clearing one or more filters or adjusting your search query.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
              {statusFilter !== 'archived' && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create New Desk</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-visible">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-5">Desk</th>
                      <th className="py-3.5 px-4">Category & Dept</th>
                      <th className="py-3.5 px-4">Joining Policy</th>
                      <th className="py-3.5 px-4">Status & Featured</th>
                      <th className="py-3.5 px-4">Members</th>
                      <th className="py-3.5 px-4">Created</th>
                      <th className="py-3.5 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDesks.map(desk => {
                      const policyMeta = getPolicyMeta(desk.joiningPolicy);
                      return (
                        <tr key={desk.id} className="hover:bg-slate-50/70 transition-colors align-top">
                          <td className="py-4 px-5 max-w-sm">
                            <div className="flex items-start gap-3">
                              <DeskIconBadge
                                name={desk.name}
                                avatar={desk.avatar}
                                iconKey={desk.iconKey}
                              />
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-sm font-extrabold text-[#14264B] truncate">
                                  {desk.name}
                                </div>
                                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                                  {desk.description}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="text-xs font-bold text-[#14264B]">{desk.category}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {desk.department || 'All Departments'}
                            </div>
                          </td>

                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className={`text-xs font-bold ${policyMeta.textClass}`}>
                              {policyMeta.label}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {policyMeta.subLabel}
                            </div>
                          </td>

                          <td className="py-4 px-4 whitespace-nowrap">{renderStatusText(desk)}</td>

                          <td className="py-4 px-4 whitespace-nowrap">{renderMemberStat(desk)}</td>

                          <td className="py-4 px-4 whitespace-nowrap text-xs font-semibold text-slate-600 tabular-nums">
                            {formatDeskDate(desk.createdAt)}
                          </td>

                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            {renderRowMenu(desk)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="lg:hidden space-y-3">
              {filteredDesks.map(desk => {
                const policyMeta = getPolicyMeta(desk.joiningPolicy);
                const deleted = isSoftDeletedDesk(desk);
                const active = isActiveOfficialDesk(desk);
                const featured = isExplicitlyFeaturedOfficialDesk(desk);

                return (
                  <article
                    key={desk.id}
                    className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <DeskIconBadge
                          name={desk.name}
                          avatar={desk.avatar}
                          iconKey={desk.iconKey}
                        />
                        <div className="min-w-0">
                          <h3 className="text-sm font-extrabold text-[#14264B] truncate">{desk.name}</h3>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {desk.category}
                            {desk.department ? ` · ${desk.department}` : ''}
                          </p>
                        </div>
                      </div>
                      {renderStatusText(desk)}
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{desk.description}</p>

                    <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-slate-100 text-xs">
                      <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">Policy</span>
                        <span className={`font-bold ${policyMeta.textClass}`}>{policyMeta.label}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">Members</span>
                        <span className="font-bold text-[#14264B] tabular-nums inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-[#2563EB]" />
                          {memberStatsByDeskId[desk.id]?.total ?? 0}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">Created</span>
                        <span className="font-semibold text-slate-600 tabular-nums">
                          {formatDeskDate(desk.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {deleted ? (
                        <button
                          type="button"
                          onClick={() => openConfirmAction('restore', desk)}
                          className="px-3 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore Desk</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openMembersDrawer(desk)}
                            className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#2563EB] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>Members ({memberStatsByDeskId[desk.id]?.total ?? 0})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(desk)}
                            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            disabled={!active}
                            onClick={() => handleToggleFeaturedQuick(desk)}
                            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                          >
                            <Star className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>{featured ? 'Unfeature' : 'Feature'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openConfirmAction(active ? 'deactivate' : 'activate', desk)}
                            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            {active ? 'Deactivate' : 'Activate'}
                          </button>

                          <button
                            type="button"
                            onClick={() => openConfirmAction('soft_delete', desk)}
                            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            <span>Archive</span>
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Desk Modal */}
      <DeskFormModal
        isOpen={formOpen}
        mode={formMode}
        initialDesk={editingDesk}
        existingDesks={allDesks}
        suggestedFeaturedOrder={suggestedFeaturedOrder}
        onClose={() => {
          setFormOpen(false);
          setEditingDesk(null);
        }}
        onSubmit={handleSaveDeskForm}
      />

      {/* Featured Display Order Modal */}
      <FeaturedOrderModal
        isOpen={featuredModalOpen}
        featuredDesks={featuredActiveDesks}
        onClose={() => setFeaturedModalOpen(false)}
        onSaveOrder={handleSaveFeaturedOrder}
      />

      {/* Soft Delete / Restore / Status Confirmation Dialog */}
      <DeskConfirmDialog
        isOpen={confirmState.open}
        actionType={confirmState.actionType}
        desk={confirmState.desk}
        processing={confirmProcessing}
        onCancel={() => {
          if (confirmProcessing) return;
          setConfirmState({ open: false, actionType: null, desk: null });
        }}
        onConfirm={handleConfirmAction}
      />

      {/* View & Manage Desk Members Drawer */}
      {activeDrawerDesk && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => !removingMemberUid && setMembersDrawerDesk(null)}
          />
          <aside className="relative w-full max-w-lg bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col z-10 p-6 overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3 min-w-0">
                <DeskIconBadge
                  name={activeDrawerDesk.name}
                  avatar={activeDrawerDesk.avatar}
                  iconKey={activeDrawerDesk.iconKey}
                />
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-[#14264B] truncate">
                    {activeDrawerDesk.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {drawerActiveMembers.length} active member{drawerActiveMembers.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMembersDrawerDesk(null)}
                disabled={Boolean(removingMemberUid)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-5 flex-1 space-y-3">
              {drawerActiveMembers.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-50 border border-slate-100 text-center space-y-2">
                  <Users className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-[#14264B]">No active members yet</p>
                  <p className="text-xs text-slate-500">
                    Approved students and faculty members will appear here.
                  </p>
                </div>
              ) : (
                drawerActiveMembers.map(member => {
                  const isConfirming = confirmRemoveMemberUid === member.uid;
                  const isRemoving = removingMemberUid === member.uid;
                  const idBadge =
                    member.role === 'faculty'
                      ? member.user.employeeId || 'Faculty'
                      : member.user.regNumber || 'Student';

                  const memberName = resolveUserDisplayName(member.user, 'User');

                  return (
                    <div
                      key={member.uid}
                      className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            const targetPath = buildMemberProfilePath(member.uid, {
                              deskId: activeDrawerDesk.id,
                              from: '/admin/desks'
                            });
                            setMembersDrawerDesk(null);
                            navigate(targetPath);
                          }}
                          className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                        >
                          {member.user.avatar ? (
                            <img
                              src={optimizeCloudinaryImageUrl(member.user.avatar)}
                              alt={memberName}
                              loading="lazy"
                              decoding="async"
                              className="w-10 h-10 rounded-xl object-cover border shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-blue-100 text-[#2563EB] text-xs font-extrabold flex items-center justify-center shrink-0">
                              {getDisplayNameInitials(memberName, 'U')}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-extrabold text-[#14264B] group-hover:text-[#2563EB] transition-colors truncate">
                              {memberName}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              <span className="uppercase font-bold text-[#2563EB]">{member.role}</span> · {idBadge}
                              {member.user.department ? ` · ${member.user.department}` : ''}
                            </div>
                            {member.joinedAt ? (
                              <div className="text-[10px] text-slate-400">
                                Joined: {formatMembershipTimestamp(member.joinedAt)}
                              </div>
                            ) : null}
                          </div>
                        </button>

                        {!isConfirming && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                const targetPath = buildMemberProfilePath(member.uid, {
                                  deskId: activeDrawerDesk.id,
                                  from: '/admin/desks'
                                });
                                setMembersDrawerDesk(null);
                                navigate(targetPath);
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-200 text-[#14264B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Profile</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(removingMemberUid)}
                              onClick={() => setConfirmRemoveMemberUid(member.uid)}
                              className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {isConfirming && (
                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-rose-800">Remove from {activeDrawerDesk.name}?</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isRemoving}
                              onClick={() => setConfirmRemoveMemberUid(null)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isRemoving}
                              onClick={() => handleRemoveDeskMember(member.uid, memberName)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                            >
                              {isRemoving ? 'Removing...' : 'Confirm'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setMembersDrawerDesk(null)}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold cursor-pointer"
              >
                Close Member Directory
              </button>
            </div>
          </aside>
        </div>
      )}
    </AdminLayout>
  );
};
