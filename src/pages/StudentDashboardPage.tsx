import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { deskService, membershipService } from '../services';
import { GroupTeam } from '../types';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Layers,
  Lock,
  RefreshCw,
  Search,
  Users,
  X,
  XCircle
} from 'lucide-react';

type PolicyFilter = 'all' | 'open' | 'approval' | 'restricted';

export const StudentDashboardPage: React.FC = () => {
  const { currentUser, updateUserProfile } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const studentUid = auth.currentUser?.uid || currentUser.id;
  const availableDesksSectionRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [officialDesks, setOfficialDesks] = useState<GroupTeam[]>([]);
  const [hasLoadedOfficial, setHasLoadedOfficial] = useState(false);
  const [activeDeskIds, setActiveDeskIds] = useState<string[]>([]);
  const [pendingMembershipDeskIds, setPendingMembershipDeskIds] = useState<string[]>([]);
  const [rejectedMembershipDeskIds, setRejectedMembershipDeskIds] = useState<string[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);

  const [userPendingDeskIds, setUserPendingDeskIds] = useState<string[]>(
    currentUser.pendingDeskRequestIds || []
  );
  const [userRejectedDeskIds, setUserRejectedDeskIds] = useState<string[]>(
    currentUser.rejectedDeskRequestIds || []
  );
  const [memberCounts, setMemberCounts] = useState<Record<string, number>>({});
  const [loadError, setLoadError] = useState('');
  const [subscriptionNonce, setSubscriptionNonce] = useState(0);

  // Search, Filter, & Action States for Available Desks
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [policyFilter, setPolicyFilter] = useState<PolicyFilter>('all');
  const [submittingDeskId, setSubmittingDeskId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState('');
  const [actionError, setActionError] = useState('');
  const [selectedDesk, setSelectedDesk] = useState<GroupTeam | null>(null);

  useEffect(() => {
    if (!studentUid) return;

    setLoadError('');
    setHasLoadedOfficial(false);
    setMembershipsLoaded(false);

    const handleListenerError = (err: Error) => {
      setLoadError(err.message || 'Unable to load official desks from Firestore.');
      setHasLoadedOfficial(true);
      setMembershipsLoaded(true);
    };

    const unsubDesks = deskService.subscribeToOfficialDesks(desks => {
      setOfficialDesks(desks);
      setHasLoadedOfficial(true);
    }, handleListenerError);

    const unsubMemberships = membershipService.subscribeToUserDeskMemberships(
      studentUid,
      state => {
        setActiveDeskIds(state.activeDeskIds);
        setPendingMembershipDeskIds(state.pendingMembershipDeskIds);
        setRejectedMembershipDeskIds(state.rejectedMembershipDeskIds);
        setMembershipsLoaded(true);
      },
      handleListenerError
    );

    const unsubRequests = membershipService.subscribeToUserRequestState(
      studentUid,
      state => {
        setUserPendingDeskIds(state.pendingDeskIds);
        setUserRejectedDeskIds(state.rejectedDeskIds);
      },
      err => {
        console.warn('Student request state subscription warning:', err);
      }
    );

    const unsubCounts = membershipService.subscribeToDeskMemberCounts(counts => {
      setMemberCounts(counts);
    });

    return () => {
      unsubDesks();
      unsubMemberships();
      unsubRequests();
      unsubCounts();
    };
  }, [studentUid, subscriptionNonce]);

  const loadingDashboard = !hasLoadedOfficial || !membershipsLoaded;

  const { myDesks, availableDesks, activeSet, pendingSet, rejectedSet } = useMemo(() => {
    const activeIds = new Set<string>(activeDeskIds);
    officialDesks.forEach(desk => {
      if (desk.leaderId === studentUid || (Array.isArray(desk.members) && desk.members.includes(studentUid))) {
        activeIds.add(desk.id);
      }
    });

    const rejectedIds = new Set<string>([...rejectedMembershipDeskIds, ...userRejectedDeskIds]);
    activeIds.forEach(id => rejectedIds.delete(id));

    const pendingIds = new Set<string>([...pendingMembershipDeskIds, ...userPendingDeskIds]);
    officialDesks.forEach(desk => {
      if (Array.isArray(desk.pendingRequests) && desk.pendingRequests.includes(studentUid)) {
        pendingIds.add(desk.id);
      }
    });
    activeIds.forEach(id => pendingIds.delete(id));
    rejectedIds.forEach(id => pendingIds.delete(id));

    const joined: GroupTeam[] = [];
    const available: GroupTeam[] = [];
    const seenDeskIds = new Set<string>();

    officialDesks.forEach(desk => {
      if (seenDeskIds.has(desk.id)) return;
      seenDeskIds.add(desk.id);

      const enhancedDesk: GroupTeam = {
        ...desk,
        membersCount:
          memberCounts[desk.id] ??
          desk.membersCount ??
          (Array.isArray(desk.members) ? desk.members.length : 0)
      };

      if (activeIds.has(desk.id)) {
        joined.push(enhancedDesk);
      } else {
        available.push(enhancedDesk);
      }
    });

    return {
      myDesks: joined,
      availableDesks: available,
      activeSet: activeIds,
      pendingSet: pendingIds,
      rejectedSet: rejectedIds
    };
  }, [
    officialDesks,
    activeDeskIds,
    pendingMembershipDeskIds,
    rejectedMembershipDeskIds,
    userPendingDeskIds,
    userRejectedDeskIds,
    studentUid,
    memberCounts
  ]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    availableDesks.forEach(desk => {
      if (desk.category) set.add(desk.category);
    });
    return Array.from(set);
  }, [availableDesks]);

  const filteredAvailableDesks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableDesks.filter(desk => {
      if (categoryFilter !== 'all' && desk.category !== categoryFilter) return false;
      const policy = desk.joiningPolicy || 'open';
      if (policyFilter !== 'all' && policy !== policyFilter) return false;
      if (!q) return true;
      return (
        (desk.name || '').toLowerCase().includes(q) ||
        (desk.description || '').toLowerCase().includes(q) ||
        (desk.department || '').toLowerCase().includes(q) ||
        (desk.category || '').toLowerCase().includes(q) ||
        (desk.room || '').toLowerCase().includes(q)
      );
    });
  }, [availableDesks, searchQuery, categoryFilter, policyFilter]);

  const activeAvailablePendingCount = useMemo(
    () => availableDesks.filter(desk => pendingSet.has(desk.id)).length,
    [availableDesks, pendingSet]
  );

  const scrollToAvailableDesks = useCallback(() => {
    if (location.hash !== '#available-desks') {
      navigate('/student/dashboard#available-desks', { replace: true });
    }
    availableDesksSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash, navigate]);

  useEffect(() => {
    if (location.hash !== '#available-desks' || loadingDashboard) return;

    const timerId = window.setTimeout(() => {
      availableDesksSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);

    return () => window.clearTimeout(timerId);
  }, [location.hash, loadingDashboard]);

  useEffect(() => {
    if (!selectedDesk) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedDesk(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedDesk]);

  const handleJoinOpenDesk = async (desk: GroupTeam) => {
    if (!studentUid) {
      setActionError('No active student session found. Please sign in again.');
      return;
    }

    setActionError('');
    setActionFeedback('');
    setSubmittingDeskId(desk.id);
    try {
      const outcome = await membershipService.joinOpenDesk(desk.id, studentUid, 'student');
      const nextJoinedIds = Array.from(new Set([...myDesks.map(d => d.id), desk.id]));
      const nextPendingIds = Array.from(pendingSet).filter(id => id !== desk.id);

      await updateUserProfile({
        deskJoined: true,
        joinedDeskIds: nextJoinedIds,
        pendingDeskRequestIds: nextPendingIds
      });

      setActionFeedback(
        outcome === 'already_joined'
          ? `You are already an active member of ${desk.name}.`
          : `Successfully joined ${desk.name}! It is now available in Your Desks.`
      );
      if (selectedDesk?.id === desk.id) {
        setSelectedDesk(null);
      }
    } catch (err: any) {
      setActionError(err?.message || 'Failed to join desk. Please try again.');
    } finally {
      setSubmittingDeskId(null);
    }
  };

  const handleRequestToJoin = async (desk: GroupTeam) => {
    if (!studentUid) {
      setActionError('No active student session found. Please sign in again.');
      return;
    }

    setActionError('');
    setActionFeedback('');
    setSubmittingDeskId(desk.id);
    try {
      const outcome = await membershipService.submitDeskJoinRequest(desk.id, studentUid, 'student');
      if (outcome === 'already_joined') {
        setActionFeedback(`You are already an active member of ${desk.name}.`);
      } else {
        setActionFeedback(
          outcome === 'already_requested'
            ? `Your join request for ${desk.name} is already awaiting admin approval.`
            : `Join request submitted for ${desk.name}. Awaiting admin approval.`
        );
      }
      if (selectedDesk?.id === desk.id) {
        setSelectedDesk(null);
      }
    } catch (err: any) {
      setActionError(err?.message || 'Failed to submit join request. Please try again.');
    } finally {
      setSubmittingDeskId(null);
    }
  };

  const getPolicyBadge = (policy?: GroupTeam['joiningPolicy']) => {
    if (policy === 'approval') {
      return {
        label: 'Approval Required',
        classes: 'bg-amber-50 text-amber-800 border-amber-200'
      };
    }
    if (policy === 'restricted') {
      return {
        label: 'Restricted',
        classes: 'bg-rose-50 text-rose-700 border-rose-200'
      };
    }
    return {
      label: 'Open Desk',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200'
    };
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex flex-col justify-between pb-24 md:pb-12 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif] text-slate-900">
      <BackgroundWaves />

      <Header onDiscoverDesksClick={scrollToAvailableDesks} />

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8 relative z-10">
        {/* Welcome Banner */}
        <section className="bg-gradient-to-br from-[#14264B] via-[#1B3365] to-[#2563EB] rounded-3xl p-6 sm:p-8 text-white shadow-lg shadow-blue-950/15">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <p className="text-xs font-semibold text-blue-100">
                {currentUser.department || 'Student Workspace'}
                {currentUser.regNumber ? ` · Reg No ${currentUser.regNumber}` : ''}
              </p>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight [text-wrap:balance]">
                Student Workspace
              </h1>
              <p className="text-base sm:text-lg font-semibold text-white/95">
                {getGreeting()}, {currentUser.name}
              </p>
              <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed max-w-xl">
                Access your campus desks, collaborate on projects, and manage your academic schedule in one place.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={scrollToAvailableDesks}
                className="px-5 py-3 rounded-xl bg-white text-[#14264B] hover:bg-blue-50 font-bold text-xs sm:text-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[#2563EB]" />
                <span>Discover Desks</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/student/timetable')}
                className="px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-xs sm:text-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Calendar className="w-4 h-4" />
                <span>My Timetable</span>
              </button>
            </div>
          </div>
        </section>

        {/* Overview Summary Strip */}
        <section aria-label="Student Overview" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">Your Desks</span>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#14264B] tabular-nums">
              {loadingDashboard ? '—' : myDesks.length}
            </div>
            <p className="text-xs text-slate-500">Active joined workspaces</p>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">Available Desks</span>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#2563EB] tabular-nums">
              {loadingDashboard ? '—' : availableDesks.length}
            </div>
            <p className="text-xs text-slate-500">Official campus desks</p>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">Pending Requests</span>
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-700 tabular-nums">
              {loadingDashboard ? '—' : activeAvailablePendingCount}
            </div>
            <p className="text-xs text-slate-500">Awaiting admin review</p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/student/timetable')}
            className="bg-white hover:border-blue-300 rounded-2xl p-5 border border-slate-200/80 text-left transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">Timetable Status</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-[#14264B]">
              {currentUser.timetableCompleted ? 'Finalized & Locked' : 'Draft / Active'}
            </div>
            <p className="text-xs text-slate-500">Weekly academic schedule</p>
          </button>
        </section>

        {/* SECTION 1 — YOUR DESKS */}
        <section aria-labelledby="your-desks-heading" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 id="your-desks-heading" className="text-xl sm:text-2xl font-extrabold text-[#14264B] tracking-tight">
                Your Desks
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Workspaces where you have active membership. Select a desk to enter its workspace.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {loadingDashboard ? 'Loading...' : `${myDesks.length} ${myDesks.length === 1 ? 'Workspace' : 'Workspaces'} Joined`}
            </span>
          </div>

          {loadingDashboard ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[0, 1, 2].map(i => (
                <div key={i} className="h-52 rounded-2xl bg-white border border-slate-200/80 animate-pulse" />
              ))}
            </div>
          ) : myDesks.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {myDesks.map(desk => (
                <article
                  key={desk.id}
                  className="bg-white rounded-2xl p-6 border border-slate-200/80 hover:border-blue-300 transition-colors flex flex-col justify-between space-y-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 overflow-hidden flex items-center justify-center shrink-0">
                        {desk.avatar ? (
                          <img
                            src={desk.avatar}
                            alt={desk.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Building2 className="w-6 h-6 text-[#2563EB]" />
                        )}
                      </div>

                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Active Member</span>
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-500 font-medium truncate">
                        {desk.category}
                        {desk.department ? ` · ${desk.department}` : ''}
                      </div>
                      <h3 className="text-lg font-extrabold text-[#14264B] leading-snug line-clamp-1">
                        {desk.name}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-2">
                        {desk.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5 tabular-nums">
                      <Users className="w-4 h-4 text-[#2563EB] shrink-0" />
                      <span>{desk.membersCount} Members</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/desk/${desk.id}`)}
                      className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Enter Desk</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-8 sm:p-10 border border-slate-200/80 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center mx-auto">
                <Layers className="w-7 h-7" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="text-lg font-extrabold text-[#14264B]">You haven't joined any desks yet.</h3>
                <p className="text-xs sm:text-sm text-slate-500">
                  Explore official campus desks below to join open workspaces or request access.
                </p>
              </div>
              <button
                type="button"
                onClick={scrollToAvailableDesks}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs sm:text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>Explore Desks</span>
              </button>
            </div>
          )}
        </section>

        {/* SECTION 2 — AVAILABLE DESKS */}
        <section
          ref={availableDesksSectionRef}
          id="available-desks"
          aria-labelledby="available-desks-heading"
          className="scroll-mt-24 space-y-5 pt-2"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 id="available-desks-heading" className="text-xl sm:text-2xl font-extrabold text-[#14264B] tracking-tight">
                Available Desks
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Browse official institutional workspaces, filter by category or policy, and join or request access.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {loadingDashboard
                ? 'Loading...'
                : `${filteredAvailableDesks.length} ${filteredAvailableDesks.length === 1 ? 'Desk' : 'Desks'} Available`}
            </span>
          </div>

          {actionFeedback && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{actionFeedback}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionFeedback('')}
                aria-label="Dismiss notification"
                className="p-1 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {actionError && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError('')}
                aria-label="Dismiss error"
                className="p-1 text-rose-700 hover:bg-rose-100 rounded-lg cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {loadError && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => setSubscriptionNonce(n => n + 1)}
                className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-50 flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Search & Filter Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative w-full md:max-w-sm">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search desks by name, department, or room..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-10 pr-3 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="all">All Categories</option>
                {availableCategories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by joining policy"
                value={policyFilter}
                onChange={e => setPolicyFilter(e.target.value as PolicyFilter)}
                className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="all">All Joining Policies</option>
                <option value="open">Open / Public</option>
                <option value="approval">Approval Required</option>
                <option value="restricted">Restricted</option>
              </select>
            </div>
          </div>

          {loadingDashboard ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[0, 1, 2].map(i => (
                <div key={i} className="h-56 rounded-2xl bg-white border border-slate-200/80 animate-pulse" />
              ))}
            </div>
          ) : availableDesks.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 border border-slate-200/80 text-center space-y-2">
              <p className="text-sm font-bold text-[#14264B]">
                {officialDesks.length === 0
                  ? 'No official campus desks are published yet.'
                  : 'You have joined all available official desks.'}
              </p>
            </div>
          ) : filteredAvailableDesks.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 sm:p-10 border border-slate-200/80 text-center space-y-3">
              <Compass className="w-9 h-9 text-slate-400 mx-auto" />
              <h3 className="text-base font-extrabold text-[#14264B]">No matching desks found</h3>
              <p className="text-xs sm:text-sm text-slate-500">
                Try adjusting your search query or filter criteria.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                  setPolicyFilter('all');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] font-bold text-xs transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredAvailableDesks.map(desk => {
                const policy = desk.joiningPolicy || 'open';
                const badge = getPolicyBadge(policy);
                const isPending = pendingSet.has(desk.id);
                const isRejected = rejectedSet.has(desk.id);
                const isRestricted = policy === 'restricted';
                const isSubmitting = submittingDeskId === desk.id;

                return (
                  <article
                    key={desk.id}
                    onClick={() => setSelectedDesk(desk)}
                    className="bg-white rounded-2xl p-6 border border-slate-200/80 hover:border-blue-300 transition-colors flex flex-col justify-between space-y-5 cursor-pointer"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200/80 overflow-hidden flex items-center justify-center shrink-0">
                          {desk.avatar ? (
                            <img
                              src={desk.avatar}
                              alt={desk.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Building2 className="w-6 h-6 text-slate-600" />
                          )}
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-full font-bold text-[11px] border whitespace-nowrap shrink-0 ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-xs text-slate-500 font-medium truncate">
                          {desk.category}
                          {desk.department ? ` · ${desk.department}` : ''}
                        </div>
                        <h3 className="text-lg font-extrabold text-[#14264B] leading-snug line-clamp-1">
                          {desk.name}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-2">
                          {desk.description}
                        </p>
                      </div>
                    </div>

                    <div
                      className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3"
                      onClick={e => e.stopPropagation()}
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5 tabular-nums">
                          <Users className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <span>{desk.membersCount} Members</span>
                        </span>
                        {desk.room && (
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">{desk.room}</div>
                        )}
                      </div>

                      {isPending ? (
                        <button
                          type="button"
                          disabled
                          className="px-3.5 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-not-allowed"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Pending Approval</span>
                        </button>
                      ) : isRejected ? (
                        <button
                          type="button"
                          disabled
                          className="px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-not-allowed"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Request Rejected</span>
                        </button>
                      ) : isRestricted ? (
                        <button
                          type="button"
                          disabled
                          className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-500 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-not-allowed"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Restricted</span>
                        </button>
                      ) : policy === 'approval' ? (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleRequestToJoin(desk)}
                          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {isSubmitting ? (
                            <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5" />
                              <span>Request to Join</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleJoinOpenDesk(desk)}
                          className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {isSubmitting ? (
                            <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <>
                              <span>Join Now</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Desk Detail Modal */}
      {selectedDesk && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="desk-detail-modal-title"
        >
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setSelectedDesk(null)} />
          <div className="relative bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-lg w-full p-6 sm:p-8 space-y-6 z-10">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-14 h-14 rounded-2xl overflow-hidden bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                  {selectedDesk.avatar ? (
                    <img
                      src={selectedDesk.avatar}
                      alt={selectedDesk.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Building2 className="w-7 h-7 text-[#2563EB]" />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">
                    {selectedDesk.category}
                  </span>
                  <h3 id="desk-detail-modal-title" className="text-xl font-extrabold text-[#14264B] truncate">
                    {selectedDesk.name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDesk(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">{selectedDesk.description}</p>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2.5 text-xs">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 font-medium">Department</span>
                <span className="font-bold text-slate-900 text-right">{selectedDesk.department || 'General'}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 font-medium">Room / Location</span>
                <span className="font-bold text-slate-900 text-right">{selectedDesk.room || 'Idea Lab'}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 font-medium">Meeting Schedule</span>
                <span className="font-bold text-slate-900 text-right">{selectedDesk.meetingTime || 'Flexible'}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 font-medium">Members</span>
                <span className="font-bold text-slate-900 tabular-nums">{selectedDesk.membersCount} Members</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 font-medium">Joining Policy</span>
                <span className="font-bold text-[#2563EB] uppercase">{selectedDesk.joiningPolicy || 'open'}</span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedDesk(null)}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Close
              </button>

              {activeSet.has(selectedDesk.id) ? (
                <button
                  type="button"
                  onClick={() => navigate(`/desk/${selectedDesk.id}`)}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                >
                  Open Workspace
                </button>
              ) : pendingSet.has(selectedDesk.id) ? (
                <button
                  type="button"
                  disabled
                  className="px-6 py-2.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 font-bold text-xs cursor-not-allowed"
                >
                  Pending Approval
                </button>
              ) : rejectedSet.has(selectedDesk.id) ? (
                <button
                  type="button"
                  disabled
                  className="px-6 py-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs cursor-not-allowed"
                >
                  Request Rejected
                </button>
              ) : selectedDesk.joiningPolicy === 'restricted' ? (
                <button
                  type="button"
                  disabled
                  className="px-6 py-2.5 rounded-xl bg-slate-100 text-slate-500 font-bold text-xs cursor-not-allowed"
                >
                  Restricted
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submittingDeskId === selectedDesk.id}
                  onClick={() => {
                    if (selectedDesk.joiningPolicy === 'approval') handleRequestToJoin(selectedDesk);
                    else handleJoinOpenDesk(selectedDesk);
                  }}
                  className="px-6 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                >
                  {submittingDeskId === selectedDesk.id
                    ? 'Processing...'
                    : selectedDesk.joiningPolicy === 'approval'
                    ? 'Request to Join'
                    : 'Join Now'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="max-w-7xl w-full mx-auto text-center text-xs text-slate-500 py-6 mt-auto relative z-10">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>

      <BottomNav />
    </div>
  );
};
