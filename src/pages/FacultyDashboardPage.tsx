import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import {
  deskService,
  facultyTimetableService,
  membershipService
} from '../services';
import { FacultyTimetableRecord, GroupTeam } from '../types';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { WorkspaceIntro } from '../components/common/WorkspaceIntro';
import { CampusAnnouncementsStrip } from '../components/common/CampusAnnouncementsStrip';
import { CoverBanner } from '../components/common/CoverBanner';
import { DeskIconBadge } from '../components/admin/DeskIconBadge';
import { FeaturedDeskRecommendationModal } from '../components/dashboard/FeaturedDeskRecommendationModal';
import { selectFeaturedRecommendedDesks } from '../utils/featuredDeskRecommendations';
import { resolveUserDisplayName } from '../utils/userDisplayName';
import { isValidUserGender } from '../utils/userGender';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Layers,
  Lock,
  RefreshCw,
  Search,
  Users,
  XCircle
} from 'lucide-react';

type PolicyFilter = 'all' | 'open' | 'approval' | 'restricted';

export const FacultyDashboardPage: React.FC = () => {
  const {
    currentUser,
    updateUserProfile,
    canShowFeaturedDeskPopup,
    markFeaturedDeskPopupShown,
    dismissFeaturedDeskPopup
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const facultyUid = auth.currentUser?.uid || currentUser.id;
  const myDesksSectionRef = useRef<HTMLElement | null>(null);
  const otherDesksSectionRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Real-time Firestore state (zero mock data)
  const [officialDesks, setOfficialDesks] = useState<GroupTeam[]>([]);
  const [desksLoaded, setDesksLoaded] = useState(false);
  const [activeMembershipDeskIds, setActiveMembershipDeskIds] = useState<string[]>([]);
  const [pendingMembershipDeskIds, setPendingMembershipDeskIds] = useState<string[]>([]);
  const [rejectedMembershipDeskIds, setRejectedMembershipDeskIds] = useState<string[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);

  const [userPendingDeskIds, setUserPendingDeskIds] = useState<string[]>(
    currentUser.pendingDeskRequestIds || []
  );
  const [userRejectedDeskIds, setUserRejectedDeskIds] = useState<string[]>(
    currentUser.rejectedDeskRequestIds || []
  );
  const [memberCountsByDeskId, setMemberCountsByDeskId] = useState<Record<string, number>>({});

  // Timetable live summary
  const [timetableRecord, setTimetableRecord] = useState<FacultyTimetableRecord | null>(null);
  const [loadingTimetable, setLoadingTimetable] = useState(true);

  // UI filtering & feedback state
  const [searchQuery, setSearchQuery] = useState('');
  const [policyFilter, setPolicyFilter] = useState<PolicyFilter>('all');
  const [submittingDeskId, setSubmittingDeskId] = useState<string | null>(null);
  const [syncError, setSyncError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionFeedback, setActionFeedback] = useState('');
  const [subscriptionNonce, setSubscriptionNonce] = useState(0);
  const [showFeaturedPopup, setShowFeaturedPopup] = useState(false);
  const [featuredPopupError, setFeaturedPopupError] = useState('');

  const loadTimetableSummary = useCallback(async () => {
    if (!facultyUid) {
      setLoadingTimetable(false);
      return;
    }
    setLoadingTimetable(true);
    try {
      const record = await facultyTimetableService.getFacultyTimetableStrict(facultyUid);
      setTimetableRecord(record);
    } catch (err) {
      console.warn('Unable to load faculty timetable summary:', err);
      setTimetableRecord(null);
    } finally {
      setLoadingTimetable(false);
    }
  }, [facultyUid]);

  useEffect(() => {
    loadTimetableSummary();
  }, [loadTimetableSummary]);

  // Real-time Firestore listeners (desks, user memberships, user request state, live member counts)
  useEffect(() => {
    if (!facultyUid) return;

    setSyncError('');
    setDesksLoaded(false);
    setMembershipsLoaded(false);

    const handleListenerError = (err: Error) => {
      setSyncError(err.message || 'Unable to sync live workspace data from Firestore.');
      setDesksLoaded(true);
      setMembershipsLoaded(true);
    };

    const unsubDesks = deskService.subscribeToOfficialDesks(desks => {
      setOfficialDesks(desks);
      setDesksLoaded(true);
    }, handleListenerError);

    const unsubMemberships = membershipService.subscribeToUserDeskMemberships(
      facultyUid,
      state => {
        setActiveMembershipDeskIds(state.activeDeskIds);
        setPendingMembershipDeskIds(state.pendingMembershipDeskIds);
        setRejectedMembershipDeskIds(state.rejectedMembershipDeskIds);
        setMembershipsLoaded(true);
      },
      handleListenerError
    );

    const unsubUserRequests = membershipService.subscribeToUserRequestState(
      facultyUid,
      state => {
        setUserPendingDeskIds(state.pendingDeskIds);
        setUserRejectedDeskIds(state.rejectedDeskIds);
      },
      err => {
        console.warn('User request state subscription warning:', err);
      }
    );

    const unsubCounts = membershipService.subscribeToDeskMemberCounts(counts => {
      setMemberCountsByDeskId(counts);
    });

    return () => {
      unsubDesks();
      unsubMemberships();
      unsubUserRequests();
      unsubCounts();
    };
  }, [facultyUid, subscriptionNonce]);

  const loadingDashboard = !desksLoaded || !membershipsLoaded;

  // Reconcile membership & request status per active official desk
  const { myDesks, otherDesks, activeSet, pendingSet, rejectedSet } = useMemo(() => {
    const activeIds = new Set<string>(activeMembershipDeskIds);
    officialDesks.forEach(desk => {
      if (desk.leaderId === facultyUid || (Array.isArray(desk.members) && desk.members.includes(facultyUid))) {
        activeIds.add(desk.id);
      }
    });

    const rejectedIds = new Set<string>([...rejectedMembershipDeskIds, ...userRejectedDeskIds]);
    activeIds.forEach(id => rejectedIds.delete(id));

    const pendingIds = new Set<string>([...pendingMembershipDeskIds, ...userPendingDeskIds]);
    officialDesks.forEach(desk => {
      if (Array.isArray(desk.pendingRequests) && desk.pendingRequests.includes(facultyUid)) {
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

      if (activeIds.has(desk.id)) {
        joined.push(desk);
      } else {
        available.push(desk);
      }
    });

    return {
      myDesks: joined,
      otherDesks: available,
      activeSet: activeIds,
      pendingSet: pendingIds,
      rejectedSet: rejectedIds
    };
  }, [
    officialDesks,
    activeMembershipDeskIds,
    pendingMembershipDeskIds,
    rejectedMembershipDeskIds,
    userPendingDeskIds,
    userRejectedDeskIds,
    facultyUid
  ]);

  // Filtered Other Desks
  const filteredOtherDesks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return otherDesks.filter(desk => {
      const policy = desk.joiningPolicy || 'open';
      if (policyFilter !== 'all' && policy !== policyFilter) return false;
      if (!query) return true;
      return (
        (desk.name || '').toLowerCase().includes(query) ||
        (desk.description || '').toLowerCase().includes(query) ||
        (desk.department || '').toLowerCase().includes(query) ||
        (desk.category || '').toLowerCase().includes(query) ||
        (desk.room || '').toLowerCase().includes(query)
      );
    });
  }, [otherDesks, searchQuery, policyFilter]);

  const activeOtherPendingCount = useMemo(
    () => otherDesks.filter(d => pendingSet.has(d.id)).length,
    [otherDesks, pendingSet]
  );

  const scheduledPeriodCount = useMemo(() => {
    if (timetableRecord) return timetableRecord.facultyClasses.length;
    if (Array.isArray(currentUser.facultyTimetableClasses)) {
      return currentUser.facultyTimetableClasses.length;
    }
    return 0;
  }, [timetableRecord, currentUser.facultyTimetableClasses]);

  const getDeskMemberCount = (desk: GroupTeam): number => {
    if (typeof memberCountsByDeskId[desk.id] === 'number') {
      return memberCountsByDeskId[desk.id];
    }
    if (typeof desk.membersCount === 'number' && Number.isFinite(desk.membersCount)) {
      return desk.membersCount;
    }
    return Array.isArray(desk.members) ? desk.members.length : 0;
  };

  const scrollToMyDesks = useCallback(() => {
    myDesksSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  useEffect(() => {
    if (location.hash === '#my-desks') {
      window.setTimeout(() => {
        myDesksSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  }, [location.hash]);

  const scrollToOtherDesks = useCallback(() => {
    otherDesksSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 350);
  }, []);

  const recommendedFeaturedDesks = useMemo(() => {
    if (loadingDashboard || syncError || !facultyUid || myDesks.length > 0) {
      return [];
    }
    const enrichedDesks = otherDesks.map(desk => ({
      ...desk,
      membersCount: getDeskMemberCount(desk)
    }));
    return selectFeaturedRecommendedDesks({
      desks: enrichedDesks,
      uid: facultyUid,
      joinedDeskIds: activeSet,
      pendingDeskIds: pendingSet,
      rejectedDeskIds: rejectedSet,
      deskJoinRestricted: currentUser.restrictions?.deskJoinRestricted === true,
      maxCount: 2
    });
  }, [
    loadingDashboard,
    syncError,
    facultyUid,
    myDesks.length,
    otherDesks,
    activeSet,
    pendingSet,
    rejectedSet,
    memberCountsByDeskId,
    currentUser.restrictions?.deskJoinRestricted
  ]);

  useEffect(() => {
    if (loadingDashboard || syncError || !facultyUid || !isValidUserGender(currentUser.gender)) return;
    if (myDesks.length > 0) {
      if (showFeaturedPopup) {
        setShowFeaturedPopup(false);
      }
      return;
    }
    if (!showFeaturedPopup && recommendedFeaturedDesks.length > 0 && canShowFeaturedDeskPopup(facultyUid)) {
      setShowFeaturedPopup(true);
    }
  }, [
    loadingDashboard,
    syncError,
    facultyUid,
    currentUser.gender,
    myDesks.length,
    recommendedFeaturedDesks.length,
    showFeaturedPopup,
    canShowFeaturedDeskPopup
  ]);

  useEffect(() => {
    if (showFeaturedPopup && facultyUid) {
      markFeaturedDeskPopupShown(facultyUid);
    }
  }, [showFeaturedPopup, facultyUid, markFeaturedDeskPopupShown]);

  const handleDismissFeaturedPopup = useCallback(() => {
    if (facultyUid) {
      dismissFeaturedDeskPopup(facultyUid);
    }
    setFeaturedPopupError('');
    setShowFeaturedPopup(false);
  }, [facultyUid, dismissFeaturedDeskPopup]);

  const handleExploreFromFeaturedPopup = useCallback(() => {
    if (facultyUid) {
      dismissFeaturedDeskPopup(facultyUid);
    }
    setFeaturedPopupError('');
    setShowFeaturedPopup(false);
    window.setTimeout(() => {
      scrollToOtherDesks();
    }, 60);
  }, [facultyUid, dismissFeaturedDeskPopup, scrollToOtherDesks]);

  const handleJoinFromFeaturedPopup = async (desk: GroupTeam) => {
    if (!facultyUid) {
      setFeaturedPopupError('No active faculty session found. Please sign in again.');
      return;
    }
    if (submittingDeskId) return;
    if (activeSet.has(desk.id)) {
      handleDismissFeaturedPopup();
      return;
    }
    if (pendingSet.has(desk.id)) {
      setFeaturedPopupError(`Your join request for ${desk.name} is already pending administrator approval.`);
      return;
    }
    if (rejectedSet.has(desk.id)) {
      setFeaturedPopupError(`Your join request for ${desk.name} was previously rejected.`);
      return;
    }

    const policy = desk.joiningPolicy || 'open';
    setFeaturedPopupError('');
    setActionError('');
    setActionFeedback('');
    setSubmittingDeskId(desk.id);

    try {
      if (policy === 'approval') {
        const outcome = await membershipService.submitDeskJoinRequest(desk.id, facultyUid, 'faculty');
        if (outcome === 'already_joined') {
          const nextJoinedIds = Array.from(new Set([...myDesks.map(d => d.id), desk.id]));
          await updateUserProfile({
            deskJoined: true,
            joinedDeskIds: nextJoinedIds,
            pendingDeskRequestIds: Array.from(pendingSet).filter(id => id !== desk.id)
          });
          setActionFeedback(`You are already an active member of ${desk.name}.`);
          handleDismissFeaturedPopup();
        } else {
          setUserPendingDeskIds(prev => (prev.includes(desk.id) ? prev : [...prev, desk.id]));
          setActionFeedback(
            outcome === 'already_requested'
              ? `Your join request for ${desk.name} is already pending administrator approval.`
              : `Join request sent for ${desk.name}. Status is now Pending approval.`
          );
        }
      } else {
        const outcome = await membershipService.joinOpenDesk(desk.id, facultyUid, 'faculty');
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
            : `Joined ${desk.name}. It is now available in My Desks.`
        );
        handleDismissFeaturedPopup();
      }
    } catch (err: any) {
      setFeaturedPopupError(err?.message || 'Unable to process desk membership right now. Please try again.');
    } finally {
      setSubmittingDeskId(null);
    }
  };

  const handleJoinOpenDesk = async (desk: GroupTeam) => {
    if (!facultyUid) {
      setActionError('No active faculty session found. Please sign in again.');
      return;
    }

    setActionError('');
    setActionFeedback('');
    setSubmittingDeskId(desk.id);
    try {
      const outcome = await membershipService.joinOpenDesk(desk.id, facultyUid, 'faculty');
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
          : `Joined ${desk.name}. It is now available in My Desks.`
      );
    } catch (err: any) {
      setActionError(err?.message || 'Unable to join this desk right now. Please try again.');
    } finally {
      setSubmittingDeskId(null);
    }
  };

  const handleRequestToJoin = async (desk: GroupTeam) => {
    if (!facultyUid) {
      setActionError('No active faculty session found. Please sign in again.');
      return;
    }

    setActionError('');
    setActionFeedback('');
    setSubmittingDeskId(desk.id);
    try {
      const outcome = await membershipService.submitDeskJoinRequest(desk.id, facultyUid, 'faculty');
      if (outcome === 'already_joined') {
        setActionFeedback(`You are already an active member of ${desk.name}.`);
        return;
      }

      setActionFeedback(
        outcome === 'already_requested'
          ? `Your join request for ${desk.name} is already pending administrator approval.`
          : `Join request sent for ${desk.name}. Status is now Pending approval.`
      );
    } catch (err: any) {
      setActionError(err?.message || 'Unable to submit join request right now.');
    } finally {
      setSubmittingDeskId(null);
    }
  };

  const getPolicyDisplay = (policy?: GroupTeam['joiningPolicy']) => {
    if (policy === 'approval') {
      return {
        label: 'Approval Required',
        className: 'text-amber-700'
      };
    }
    if (policy === 'restricted') {
      return {
        label: 'Restricted',
        className: 'text-rose-700'
      };
    }
    return {
      label: 'Open Desk',
      className: 'text-emerald-700'
    };
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex flex-col justify-between pb-24 md:pb-12 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif] text-slate-900">
      <BackgroundWaves />

      <Header onMyDesksClick={scrollToMyDesks} />

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-9 relative z-10">
        {/* Workspace Introduction */}
        <WorkspaceIntro
          title="Faculty Workspace"
          userName={resolveUserDisplayName(currentUser, 'User')}
          subtitle="Your academic workspace to manage desks, teaching schedules, and campus collaboration."
        />

        <CampusAnnouncementsStrip role="faculty" />

        {/* Feedback / Error Banners */}
        {syncError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{syncError}</span>
            </div>
            <button
              type="button"
              onClick={() => setSubscriptionNonce(n => n + 1)}
              className="px-4 py-2 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Sync</span>
            </button>
          </div>
        )}

        {actionError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {actionFeedback && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
        )}

        {/* SECTION 1 — MY DESKS */}
        <section id="my-desks-section" ref={myDesksSectionRef} aria-labelledby="my-desks-heading" className="space-y-4 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 id="my-desks-heading" className="text-xl sm:text-2xl font-extrabold text-[#14264B] tracking-tight">
                My Desks
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Workspaces where you have active membership. Open a desk to view live availability and collaborate.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {myDesks.length} {myDesks.length === 1 ? 'Active Desk' : 'Active Desks'}
            </span>
          </div>

          {loadingDashboard ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[0, 1, 2].map(idx => (
                <div key={idx} className="h-56 rounded-2xl bg-white border border-slate-200/80 animate-pulse" />
              ))}
            </div>
          ) : myDesks.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {myDesks.map(desk => (
                <article
                  key={desk.id}
                  className="bg-white rounded-2xl overflow-hidden border border-slate-200/80 hover:border-blue-300 transition-colors flex flex-col justify-between"
                >
                  <CoverBanner
                    src={desk.coverImage}
                    alt={`${desk.name} cover`}
                    heightClass="h-24"
                  />
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <DeskIconBadge
                          name={desk.name}
                          avatar={desk.avatar}
                          iconKey={desk.iconKey}
                          sizeClass="w-12 h-12"
                          iconClass="w-6 h-6"
                        />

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
                        <span>{getDeskMemberCount(desk)} Members</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate(`/desk/${desk.id}`)}
                        className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Open Desk</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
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
                  Browse the official workspaces below to join an open desk or request access to an approval-based desk.
                </p>
              </div>
              <button
                type="button"
                onClick={scrollToOtherDesks}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs sm:text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>Explore Desks</span>
              </button>
            </div>
          )}
        </section>

        {/* SECTION 2 — OVERVIEW SUMMARY STRIP */}
        <section aria-label="Faculty Overview" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">My Desks</span>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#14264B] tabular-nums">
              {loadingDashboard ? '—' : myDesks.length}
            </div>
            <p className="text-xs text-slate-500">Active joined workspaces</p>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">Available Desks</span>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#2563EB] tabular-nums">
              {loadingDashboard ? '—' : otherDesks.length}
            </div>
            <p className="text-xs text-slate-500">Other active official desks</p>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">Pending Requests</span>
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-700 tabular-nums">
              {loadingDashboard ? '—' : activeOtherPendingCount}
            </div>
            <p className="text-xs text-slate-500">Awaiting admin approval</p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/faculty/timetable')}
            className="bg-white hover:border-blue-300 rounded-2xl p-5 border border-slate-200/80 text-left transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">Weekly Teaching Schedule</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#14264B] tabular-nums">
              {loadingTimetable ? '—' : scheduledPeriodCount}
            </div>
            <p className="text-xs text-slate-500">
              {loadingTimetable
                ? 'Loading schedule...'
                : timetableRecord?.status === 'FINALIZED'
                ? 'Finalized teaching periods'
                : 'Periods scheduled'}
            </p>
          </button>
        </section>

        {/* SECTION 3 — AVAILABLE DESKS */}
        <section
          id="other-desks-section"
          ref={otherDesksSectionRef}
          aria-labelledby="other-desks-heading"
          className="space-y-5 pt-2"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <h2 id="other-desks-heading" className="text-xl sm:text-2xl font-extrabold text-[#14264B] tracking-tight">
                Available Desks
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Official campus desks published by administrators that you have not yet joined.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {/* Search */}
              <div className="relative min-w-[240px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search official desks..."
                  className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pl-10 pr-3 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
              </div>

              {/* Policy Filter Segmented Controls */}
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'open', label: 'Open' },
                    { key: 'approval', label: 'Approval' },
                    { key: 'restricted', label: 'Restricted' }
                  ] as const
                ).map(tab => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setPolicyFilter(tab.key)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      policyFilter === tab.key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loadingDashboard ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[0, 1, 2].map(idx => (
                <div key={idx} className="h-64 rounded-2xl bg-white border border-slate-200/80 animate-pulse" />
              ))}
            </div>
          ) : filteredOtherDesks.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredOtherDesks.map(desk => {
                const policy = desk.joiningPolicy || 'open';
                const policyMeta = getPolicyDisplay(policy);
                const isPending = pendingSet.has(desk.id);
                const isRejected = rejectedSet.has(desk.id);
                const isRestricted = policy === 'restricted';
                const isSubmitting = submittingDeskId === desk.id;

                return (
                  <article
                    key={desk.id}
                    className="bg-white rounded-2xl overflow-hidden border border-slate-200/80 hover:border-slate-300 transition-colors flex flex-col justify-between"
                  >
                    <CoverBanner
                      src={desk.coverImage}
                      alt={`${desk.name} cover`}
                      heightClass="h-24"
                    />
                    <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <DeskIconBadge
                          name={desk.name}
                          avatar={desk.avatar}
                          iconKey={desk.iconKey}
                          sizeClass="w-12 h-12"
                          iconClass="w-6 h-6"
                        />

                        <div className="text-right space-y-0.5">
                          <div className={`text-xs font-bold ${policyMeta.className}`}>
                            {policyMeta.label}
                          </div>
                          <div className="text-[11px] font-medium text-slate-500">
                            {isPending
                              ? 'Pending Approval'
                              : isRejected
                              ? 'Request Rejected'
                              : isRestricted
                              ? 'Access Restricted'
                              : 'Not Joined'}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-xs text-slate-500 font-medium truncate">
                          {desk.category}
                          {desk.department ? ` · ${desk.department}` : ''}
                          {desk.room ? ` · ${desk.room}` : ''}
                        </div>
                        <h3 className="text-lg font-extrabold text-[#14264B] leading-snug line-clamp-1">
                          {desk.name}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-3">
                          {desk.purpose || desk.description}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600 tabular-nums pt-1">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <span>{getDeskMemberCount(desk)} Members</span>
                        </span>
                        {desk.meetingTime && (
                          <span className="text-slate-500 font-medium truncate max-w-[150px]">
                            {desk.meetingTime}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      {isRestricted ? (
                        <>
                          <button
                            type="button"
                            disabled
                            className="w-full py-2.5 px-4 rounded-xl bg-slate-100 text-slate-500 border border-slate-200 font-bold text-xs flex items-center justify-center gap-2 cursor-not-allowed whitespace-nowrap"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Restricted</span>
                          </button>
                          <p className="text-[11px] text-rose-700 font-medium text-center">
                            Joining is restricted by the administrator.
                          </p>
                        </>
                      ) : isPending ? (
                        <>
                          <button
                            type="button"
                            disabled
                            className="w-full py-2.5 px-4 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 font-bold text-xs flex items-center justify-center gap-2 cursor-not-allowed whitespace-nowrap"
                          >
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span>Pending</span>
                          </button>
                          <p className="text-[11px] text-slate-500 text-center">
                            Awaiting administrator review.
                          </p>
                        </>
                      ) : isRejected ? (
                        <>
                          <button
                            type="button"
                            disabled
                            className="w-full py-2.5 px-4 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs flex items-center justify-center gap-2 cursor-not-allowed whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5 text-rose-600" />
                            <span>Rejected</span>
                          </button>
                          <p className="text-[11px] text-rose-700 text-center">
                            Your join request was not approved by the administrator.
                          </p>
                        </>
                      ) : policy === 'approval' ? (
                        <button
                          type="button"
                          disabled={Boolean(submittingDeskId)}
                          onClick={() => handleRequestToJoin(desk)}
                          className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {isSubmitting ? (
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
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
                          disabled={Boolean(submittingDeskId)}
                          onClick={() => handleJoinOpenDesk(desk)}
                          className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {isSubmitting ? (
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <>
                              <span>Join Now</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-8 border border-slate-200/80 text-center space-y-2">
              <p className="text-sm font-bold text-[#14264B]">
                {officialDesks.length === 0
                  ? 'No official desks are published yet.'
                  : otherDesks.length === 0
                  ? 'You have joined all currently active official desks.'
                  : 'No desks match your current search or policy filter.'}
              </p>
              <p className="text-xs text-slate-500">
                {officialDesks.length === 0
                  ? 'Official desks created by an administrator will appear here automatically in real time.'
                  : searchQuery || policyFilter !== 'all'
                  ? 'Try clearing your search or switching back to the All filter.'
                  : 'New official desks added by administrators will appear here automatically.'}
              </p>
            </div>
          )}
        </section>
      </main>

      {/* Featured Desk Recommendation Popup */}
      <FeaturedDeskRecommendationModal
        isOpen={showFeaturedPopup}
        desks={recommendedFeaturedDesks}
        pendingDeskIds={pendingSet}
        submittingDeskId={submittingDeskId}
        errorMessage={featuredPopupError}
        onClearError={() => setFeaturedPopupError('')}
        onJoinDesk={handleJoinFromFeaturedPopup}
        onExploreDesks={handleExploreFromFeaturedPopup}
        onMaybeLater={handleDismissFeaturedPopup}
      />

      <footer className="max-w-7xl w-full mx-auto text-center text-xs text-slate-500 py-6 mt-auto relative z-10">
        Saveetha Engineering College · AICTE Idea Lab · Sync Desk
      </footer>

      <BottomNav />
    </div>
  );
};
