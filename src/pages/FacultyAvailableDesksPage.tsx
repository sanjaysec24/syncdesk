import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { deskService, membershipService } from '../services';
import { GroupTeam } from '../types';
import { InstitutionalLogos } from '../components/branding/InstitutionalLogos';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import { BackButton } from '../components/common/BackButton';
import { CoverBanner } from '../components/common/CoverBanner';
import { DeskIconBadge } from '../components/admin/DeskIconBadge';
import {
  Users,
  CheckCircle2,
  ArrowRight,
  Clock,
  Lock,
  Building2,
  AlertTriangle,
  Info,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';

export const FacultyAvailableDesksPage: React.FC = () => {
  const { currentUser, updateUserProfile } = useApp();
  const navigate = useNavigate();

  const facultyUid = auth.currentUser?.uid || currentUser.id;

  const [featuredDesks, setFeaturedDesks] = useState<GroupTeam[]>([]);
  const [totalOfficialCount, setTotalOfficialCount] = useState<number>(0);
  const [eligibleFeaturedCount, setEligibleFeaturedCount] = useState<number>(0);
  const [joinedIds, setJoinedIds] = useState<string[]>(currentUser.joinedDeskIds || []);
  const [pendingIds, setPendingIds] = useState<string[]>(currentUser.pendingDeskRequestIds || []);
  const [loadingDesks, setLoadingDesks] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submittingDeskId, setSubmittingDeskId] = useState<string | null>(null);
  const [continuing, setContinuing] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadFeaturedDesksAndState = useCallback(async () => {
    setLoadingDesks(true);
    setLoadError('');
    try {
      const [deskResult, membershipState] = await Promise.all([
        deskService.getOfficialFeaturedDesks(),
        facultyUid
          ? membershipService.getUserMembershipAndRequestState(facultyUid)
          : Promise.resolve({ activeDeskIds: [], pendingDeskIds: [] })
      ]);

      setFeaturedDesks(deskResult.desks);
      setTotalOfficialCount(deskResult.totalOfficialCount);
      setEligibleFeaturedCount(deskResult.eligibleFeaturedCount);

      const activeSet = new Set<string>([
        ...(currentUser.joinedDeskIds || []),
        ...membershipState.activeDeskIds,
        ...deskResult.desks.filter(d => d.members?.includes(facultyUid)).map(d => d.id)
      ]);
      const pendingSet = new Set<string>([
        ...(currentUser.pendingDeskRequestIds || []),
        ...membershipState.pendingDeskIds,
        ...deskResult.desks.filter(d => d.pendingRequests?.includes(facultyUid)).map(d => d.id)
      ]);

      activeSet.forEach(id => pendingSet.delete(id));

      setJoinedIds(Array.from(activeSet));
      setPendingIds(Array.from(pendingSet));
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load official featured desks from Firestore. Please retry.');
    } finally {
      setLoadingDesks(false);
    }
  }, [facultyUid, currentUser.joinedDeskIds, currentUser.pendingDeskRequestIds]);

  useEffect(() => {
    loadFeaturedDesksAndState();
  }, [loadFeaturedDesksAndState]);

  const handleJoinOpenDesk = async (desk: GroupTeam) => {
    if (!facultyUid) {
      setError('No active faculty session found. Please sign in again.');
      return;
    }

    setError('');
    setFeedback('');
    setSubmittingDeskId(desk.id);
    try {
      const outcome = await membershipService.joinOpenDesk(desk.id, facultyUid);
      const nextJoinedIds = Array.from(new Set([...joinedIds, desk.id]));
      const nextPendingIds = pendingIds.filter(id => id !== desk.id);

      await updateUserProfile({
        deskJoined: true,
        joinedDeskIds: nextJoinedIds,
        pendingDeskRequestIds: nextPendingIds,
        currentOnboardingStep: 'AVAILABLE_DESKS',
        onboardingStep: 'desk_discovery'
      });

      setJoinedIds(nextJoinedIds);
      setPendingIds(nextPendingIds);
      setFeedback(
        outcome === 'already_joined'
          ? `You are already a member of ${desk.name}.`
          : `Successfully joined ${desk.name}. You can explore more desks or click Continue when ready.`
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to join this desk. Please try again.');
    } finally {
      setSubmittingDeskId(null);
    }
  };

  const handleRequestToJoin = async (desk: GroupTeam) => {
    if (!facultyUid) {
      setError('No active faculty session found. Please sign in again.');
      return;
    }

    setError('');
    setFeedback('');
    setSubmittingDeskId(desk.id);
    try {
      const outcome = await membershipService.submitDeskJoinRequest(desk.id, facultyUid);

      if (outcome === 'already_joined') {
        const nextJoinedIds = Array.from(new Set([...joinedIds, desk.id]));
        const nextPendingIds = pendingIds.filter(id => id !== desk.id);
        setJoinedIds(nextJoinedIds);
        setPendingIds(nextPendingIds);
        setFeedback(`You are already an active member of ${desk.name}.`);
        return;
      }

      const nextPendingIds = Array.from(new Set([...pendingIds, desk.id]));
      await updateUserProfile({
        pendingDeskRequestIds: nextPendingIds,
        currentOnboardingStep: 'AVAILABLE_DESKS',
        onboardingStep: 'desk_discovery'
      });

      setPendingIds(nextPendingIds);
      setFeedback(
        outcome === 'already_requested'
          ? `Your join request for ${desk.name} is already pending Admin approval.`
          : `Join request submitted for ${desk.name}. Status is now Pending Admin approval.`
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to submit join request. Please try again.');
    } finally {
      setSubmittingDeskId(null);
    }
  };

  const handleContinue = async () => {
    setError('');
    setContinuing(true);
    try {
      await updateUserProfile({
        deskDiscoveryCompleted: true,
        onboardingCompleted: true,
        currentOnboardingStep: 'DASHBOARD',
        onboardingStep: 'completed',
        joinedDeskIds: joinedIds,
        pendingDeskRequestIds: pendingIds
      });
      navigate('/faculty', { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Failed to save your onboarding completion. Please try again.');
    } finally {
      setContinuing(false);
    }
  };

  const handleSkipForNow = async () => {
    setError('');
    setSkipping(true);
    try {
      await updateUserProfile({
        deskDiscoverySkipped: true,
        deskDiscoveryCompleted: true,
        onboardingCompleted: true,
        currentOnboardingStep: 'DASHBOARD',
        onboardingStep: 'completed'
      });
      navigate('/faculty', { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Failed to save your skip preference. Please try again.');
    } finally {
      setSkipping(false);
    }
  };

  const hasSelectedOrRequestedDesk = joinedIds.length > 0 || pendingIds.length > 0;
  const isBusy = Boolean(submittingDeskId) || continuing || skipping;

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

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F3EEFF] via-[#FFFFFF] to-[#EEF2FF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <BackgroundWaves />

      <header className="max-w-[1200px] w-full mx-auto bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200/80 px-6 py-3.5 flex items-center justify-between relative z-10">
        <InstitutionalLogos compact />
        <span className="px-3.5 py-1.5 rounded-full bg-blue-50 text-[#2563EB] font-extrabold text-xs border border-blue-100">
          Faculty Onboarding • Step 6
        </span>
      </header>

      <main className="max-w-[1200px] w-full mx-auto my-auto py-8 space-y-4 relative z-10">
        {currentUser.onboardingCompleted && <BackButton fallbackPath="/faculty" />}
        <div className="bg-white rounded-[28px] shadow-xl shadow-indigo-950/10 border border-slate-100 p-6 sm:p-10 space-y-8">
          {/* Page Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 border-b border-slate-100 pb-6">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-extrabold text-[11px] uppercase tracking-wider border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Faculty Timetable Successfully Finalized</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black text-[#101B45] tracking-tight">
                Discover Your Workspace
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium max-w-2xl leading-relaxed">
                Choose a desk to connect with your academic community, collaborate with members, and manage your activities.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {hasSelectedOrRequestedDesk && (
                <button
                  type="button"
                  onClick={handleContinue}
                  disabled={isBusy}
                  className="px-6 py-3.5 rounded-2xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {continuing ? (
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Continue</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleSkipForNow}
                disabled={isBusy}
                className="px-5 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {skipping ? (
                  <span className="w-4 h-4 border-2 border-slate-600 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span>Skip for Now</span>
                )}
              </button>
            </div>
          </div>

          {/* Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-black text-[#14264B] tracking-tight">
                Featured Desks
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                Explore these recommended workspaces to get started.
              </p>
            </div>
            {!loadingDesks && !loadError && (
              <span className="text-xs font-extrabold text-slate-500">
                Showing {featuredDesks.length} of 3 Featured Official Desks
              </span>
            )}
          </div>

          {feedback && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loadError && (
            <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-bold flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={loadFeaturedDesksAndState}
                className="px-4 py-2 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-extrabold hover:bg-rose-100 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {!loadingDesks && !loadError && eligibleFeaturedCount < 3 && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-semibold flex items-start gap-2.5">
              <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-extrabold">
                  {eligibleFeaturedCount === 0
                    ? 'No Admin-featured official desks are currently available.'
                    : `Only ${eligibleFeaturedCount} of 3 Admin-featured official desks are currently configured.`}
                </div>
                <div className="text-xs text-amber-800">
                  {totalOfficialCount > 0 && eligibleFeaturedCount === 0
                    ? `${totalOfficialCount} official desk(s) exist in Firestore, but none are marked as featured (isFeatured or featuredOrder) by an Admin yet. You can skip for now and join desks later.`
                    : 'Only official desks explicitly designated as featured by an Admin are displayed here. You can still skip this step and continue.'}
                </div>
              </div>
            </div>
          )}

          {loadingDesks ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[0, 1, 2].map(idx => (
                <div key={idx} className="h-80 rounded-[24px] bg-slate-100 animate-pulse border border-slate-200/70" />
              ))}
            </div>
          ) : featuredDesks.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {featuredDesks.map(desk => {
                const policy = desk.joiningPolicy || 'open';
                const policyBadge = getPolicyBadge(policy);
                const isJoined = joinedIds.includes(desk.id);
                const isPending = !isJoined && pendingIds.includes(desk.id);
                const isRestricted = policy === 'restricted';
                const isSubmitting = submittingDeskId === desk.id;
                const purposeSummary =
                  desk.purpose ||
                  `Workspace for ${desk.department || desk.category} collaboration (${desk.room || 'Campus'}${desk.meetingTime ? ` • ${desk.meetingTime}` : ''}).`;

                return (
                  <div
                    key={desk.id}
                    className="bg-slate-50/70 hover:bg-white rounded-[24px] border border-slate-200/80 hover:border-blue-300 hover:shadow-xl hover:shadow-blue-950/8 transition-all flex flex-col justify-between relative overflow-hidden"
                  >
                    {desk.coverImage ? (
                      <CoverBanner
                        src={desk.coverImage}
                        alt={`${desk.name} cover`}
                        heightClass="h-24"
                      />
                    ) : (
                      <div className="h-1.5 w-full bg-[#2563EB]" />
                    )}

                    <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                    <div className="space-y-4">
                      {/* Icon / Image + Joining Policy */}
                      <div className="flex items-start justify-between gap-3">
                        <DeskIconBadge
                          name={desk.name}
                          avatar={desk.avatar}
                          iconKey={desk.iconKey}
                          sizeClass="w-14 h-14"
                          iconClass="w-7 h-7"
                        />
                        <span className={`px-2.5 py-1 rounded-full font-extrabold text-[10px] uppercase tracking-wider border ${policyBadge.classes}`}>
                          {policyBadge.label}
                        </span>
                      </div>

                      {/* Department / Category + Name + Description */}
                      <div className="space-y-1.5">
                        <span className="inline-block text-[11px] font-extrabold text-[#2563EB] uppercase tracking-wider">
                          {desk.department || desk.category}
                        </span>
                        <h3 className="text-lg font-black text-[#101B45] leading-snug">{desk.name}</h3>
                        <p className="text-xs text-slate-600 font-medium leading-relaxed line-clamp-3">
                          {desk.description}
                        </p>
                      </div>

                      {/* Purpose Explanation */}
                      <div className="p-3 rounded-2xl bg-white border border-slate-200/70 text-[11px] text-slate-600 leading-relaxed">
                        <span className="font-extrabold text-slate-800">Purpose: </span>
                        {purposeSummary}
                      </div>

                      {/* Member Count */}
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 pt-1">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-[#2563EB]" />
                          <span>{desk.membersCount ?? desk.members?.length ?? 0} Members</span>
                        </span>
                        {desk.room && (
                          <span className="text-[11px] text-slate-500 font-semibold truncate max-w-[140px]">
                            {desk.room}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Action Area */}
                    <div className="space-y-2 pt-1">
                      {isJoined ? (
                        <div className="w-full py-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Joined</span>
                        </div>
                      ) : isPending ? (
                        <div className="w-full py-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2">
                          <Clock className="w-4 h-4 text-amber-600" />
                          <span>Pending</span>
                        </div>
                      ) : isRestricted ? (
                        <>
                          <button
                            type="button"
                            disabled
                            className="w-full py-3.5 rounded-2xl bg-slate-200 text-slate-500 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-not-allowed"
                          >
                            <Lock className="w-4 h-4" />
                            <span>Restricted</span>
                          </button>
                          <p className="text-[11px] text-rose-600 font-semibold text-center">
                            Access to this desk is restricted by the administrator.
                          </p>
                        </>
                      ) : policy === 'approval' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRequestToJoin(desk)}
                          className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs sm:text-sm shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          {isSubmitting ? (
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <>
                              <Clock className="w-4 h-4" />
                              <span>Request to Join</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleJoinOpenDesk(desk)}
                          className="w-full py-3.5 rounded-2xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          {isSubmitting ? (
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <>
                              <span>Join Now</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </main>

      <footer className="max-w-[1200px] w-full mx-auto text-center text-xs text-slate-500 py-4 mt-auto relative z-10">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>
    </div>
  );
};
