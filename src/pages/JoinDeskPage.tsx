import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { deskService, membershipService } from '../services';
import { GroupTeam } from '../types';
import { InstitutionalLogos } from '../components/branding/InstitutionalLogos';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import {
  Check,
  Hash,
  Link as LinkIcon,
  Search,
  Users,
  ArrowRight,
  Lightbulb,
  Clock,
  Lock,
  AlertTriangle
} from 'lucide-react';

export const JoinDeskPage: React.FC = () => {
  const { currentUser, updateUserProfile } = useApp();
  const navigate = useNavigate();

  const studentUid = auth.currentUser?.uid || currentUser.id;

  const [activeTab, setActiveTab] = useState<'code' | 'link'>('code');
  const [inviteInput, setInviteInput] = useState('');
  const [officialDesks, setOfficialDesks] = useState<GroupTeam[]>([]);
  const [selectedDeskId, setSelectedDeskId] = useState<string>('');
  const [activeDeskIds, setActiveDeskIds] = useState<string[]>([]);
  const [pendingDeskIds, setPendingDeskIds] = useState<string[]>([]);
  const [rejectedDeskIds, setRejectedDeskIds] = useState<string[]>([]);
  const [memberCounts, setMemberCounts] = useState<Record<string, number>>({});
  const [loadingDesks, setLoadingDesks] = useState(true);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setLoadingDesks(true);
    const unsubDesks = deskService.subscribeToOfficialDesks(
      desks => {
        setOfficialDesks(desks);
        setSelectedDeskId(prev => {
          if (prev && desks.some(d => d.id === prev)) return prev;
          return desks[0]?.id || '';
        });
        setLoadingDesks(false);
      },
      err => {
        setError(err.message || 'Unable to load official desks.');
        setLoadingDesks(false);
      }
    );

    const unsubMemberships = membershipService.subscribeToUserDeskMemberships(studentUid, state => {
      setActiveDeskIds(state.activeDeskIds);
    });

    const unsubRequests = membershipService.subscribeToUserRequestState(studentUid, state => {
      setPendingDeskIds(state.pendingDeskIds);
      setRejectedDeskIds(state.rejectedDeskIds);
    });

    const unsubCounts = membershipService.subscribeToDeskMemberCounts(counts => {
      setMemberCounts(counts);
    });

    return () => {
      unsubDesks();
      unsubMemberships();
      unsubRequests();
      unsubCounts();
    };
  }, [studentUid]);

  const searchedDesk = useMemo(
    () => officialDesks.find(d => d.id === selectedDeskId) || officialDesks[0] || null,
    [officialDesks, selectedDeskId]
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const query = inviteInput.trim().toLowerCase();
    if (!query) {
      if (officialDesks[0]) setSelectedDeskId(officialDesks[0].id);
      return;
    }

    const found = officialDesks.find(
      g =>
        g.name.toLowerCase().includes(query) ||
        g.id.toLowerCase().includes(query) ||
        (g.department || '').toLowerCase().includes(query)
    );
    if (found) {
      setSelectedDeskId(found.id);
    } else {
      setError('No matching active official desk was found.');
    }
  };

  const handleJoinDesk = async () => {
    if (!searchedDesk || !studentUid) return;
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const policy = searchedDesk.joiningPolicy || 'open';
      if (policy === 'restricted') {
        setError('This desk is restricted by the administrator.');
        return;
      }

      if (policy === 'approval') {
        const outcome = await membershipService.submitDeskJoinRequest(searchedDesk.id, studentUid, 'student');
        setSuccess(
          outcome === 'already_requested'
            ? `Your join request for ${searchedDesk.name} is already pending approval.`
            : `Join request submitted for ${searchedDesk.name}.`
        );
      } else {
        await membershipService.joinOpenDesk(searchedDesk.id, studentUid, 'student');
        await updateUserProfile({
          deskJoined: true,
          joinedDeskIds: Array.from(new Set([...activeDeskIds, searchedDesk.id]))
        });
        setSuccess(`Successfully joined ${searchedDesk.name}! Redirecting to Dashboard...`);
        window.setTimeout(() => {
          navigate(currentUser.role === 'admin' ? '/admin' : '/student/dashboard');
        }, 800);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to process desk action.');
    } finally {
      setLoading(false);
    }
  };

  const selectedPolicy = searchedDesk?.joiningPolicy || 'open';
  const isAlreadyJoined = Boolean(searchedDesk && activeDeskIds.includes(searchedDesk.id));
  const isPending = Boolean(searchedDesk && !isAlreadyJoined && pendingDeskIds.includes(searchedDesk.id));
  const isRejected = Boolean(searchedDesk && !isAlreadyJoined && rejectedDeskIds.includes(searchedDesk.id));
  const isRestricted = selectedPolicy === 'restricted';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F3EEFF] via-[#FFFFFF] to-[#EEF2FF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <BackgroundWaves />

      <header className="max-w-[1120px] w-full mx-auto bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200/80 px-6 py-3.5 flex items-center justify-between">
        <InstitutionalLogos compact />
      </header>

      <main className="max-w-[900px] w-full mx-auto my-auto py-8">
        <div className="bg-white rounded-[24px] shadow-xl shadow-indigo-950/10 border border-slate-100 p-8 sm:p-10 space-y-8">
          <div className="text-center space-y-2">
            <span className="inline-block px-3.5 py-1 rounded-full bg-blue-50 text-blue-600 font-extrabold text-[11px] uppercase tracking-wider border border-blue-100">
              STEP 4 OF 4 — JOIN A DESK
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-[#101B45] tracking-tight">
              Join a Desk
            </h2>
            <p className="text-sm text-slate-500 font-medium">
              Be part of a workspace, collaborate on ideas, projects and more.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 max-w-lg mx-auto">
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                activeTab === 'code'
                  ? 'bg-blue-50/60 border-blue-500 shadow-xs text-blue-900'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${activeTab === 'code' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                <Hash className="w-4 h-4" />
              </div>
              <span className="font-extrabold text-xs sm:text-sm">Enter Invite Code</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('link')}
              className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                activeTab === 'link'
                  ? 'bg-blue-50/60 border-blue-500 shadow-xs text-blue-900'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${activeTab === 'link' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                <LinkIcon className="w-4 h-4" />
              </div>
              <span className="font-extrabold text-xs sm:text-sm">Join with Invite Link</span>
            </button>
          </div>

          <form onSubmit={handleSearch} className="flex gap-3 max-w-lg mx-auto">
            <div className="relative flex-1">
              <Hash className="absolute left-4 top-4 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={inviteInput}
                onChange={e => setInviteInput(e.target.value)}
                placeholder="Search desk by name or ID"
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-3.5 rounded-2xl bg-[#1769FF] hover:bg-blue-700 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all flex items-center gap-2 cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" />
              <span>Find Desk</span>
            </button>
          </form>

          {officialDesks.length > 1 && (
            <div className="flex flex-wrap justify-center gap-2 max-w-lg mx-auto">
              {officialDesks.map(desk => (
                <button
                  key={desk.id}
                  type="button"
                  onClick={() => {
                    setSelectedDeskId(desk.id);
                    setError('');
                    setSuccess('');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    searchedDesk?.id === desk.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {desk.name}
                </button>
              ))}
            </div>
          )}

          {loadingDesks ? (
            <div className="bg-slate-50 rounded-3xl p-8 border border-slate-200/80 text-center text-xs font-bold text-slate-500 max-w-lg mx-auto">
              Loading official desks...
            </div>
          ) : searchedDesk ? (
            <div className="bg-slate-50 rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4 max-w-lg mx-auto w-full">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-orange-50 border border-orange-100 text-orange-600 flex items-center justify-center font-bold shadow-xs overflow-hidden">
                    {searchedDesk.avatar ? (
                      <img src={searchedDesk.avatar} alt={searchedDesk.name} className="w-full h-full object-cover" />
                    ) : (
                      <Lightbulb className="w-7 h-7 text-orange-500" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold text-slate-900 text-base">{searchedDesk.name}</h3>
                    </div>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <Users className="w-3.5 h-3.5 text-slate-400" /> {searchedDesk.department || searchedDesk.category}
                    </p>
                  </div>
                </div>

                <span
                  className={`px-3 py-1 rounded-full font-bold text-xs border w-fit ${
                    selectedPolicy === 'restricted'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : selectedPolicy === 'approval'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {selectedPolicy === 'restricted'
                    ? 'Restricted'
                    : selectedPolicy === 'approval'
                    ? 'Approval Required'
                    : 'Public Desk'}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {searchedDesk.description}
              </p>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500 gap-2">
                <span className="flex items-center gap-1.5 font-bold text-slate-700">
                  <Users className="w-4 h-4 text-blue-600" />{' '}
                  {memberCounts[searchedDesk.id] ?? searchedDesk.membersCount ?? searchedDesk.members?.length ?? 0} Members
                </span>
                <span className="font-semibold text-slate-600">
                  {searchedDesk.category}
                  {searchedDesk.room ? ` • ${searchedDesk.room}` : ''}
                </span>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 rounded-3xl p-8 border border-slate-200/80 text-center text-xs font-semibold text-slate-500 max-w-lg mx-auto">
              No active official desks are currently published by an administrator.
            </div>
          )}

          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-bold text-xs flex items-center gap-2 max-w-lg mx-auto">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" /> {error}
            </div>
          )}

          {success && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs flex items-center gap-2 max-w-lg mx-auto">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" /> {success}
            </div>
          )}

          <div className="pt-6 border-t border-slate-100 flex items-center justify-between gap-4 max-w-lg mx-auto w-full">
            <button
              type="button"
              onClick={() => navigate('/student/dashboard')}
              className="px-6 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm transition-colors cursor-pointer"
            >
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={
                isAlreadyJoined && searchedDesk
                  ? () => navigate(`/desk/${searchedDesk.id}`)
                  : handleJoinDesk
              }
              disabled={loading || !searchedDesk || isPending || isRejected || isRestricted}
              className="flex-1 max-w-xs py-4 rounded-2xl bg-gradient-to-r from-[#1769FF] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
              ) : isAlreadyJoined ? (
                <>
                  <span>Open Desk</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : isPending ? (
                <>
                  <Clock className="w-4 h-4" />
                  <span>Pending Approval</span>
                </>
              ) : isRejected ? (
                <span>Request Rejected</span>
              ) : isRestricted ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Restricted</span>
                </>
              ) : selectedPolicy === 'approval' ? (
                <>
                  <Clock className="w-4 h-4" />
                  <span>Request to Join</span>
                </>
              ) : (
                <>
                  <span>Join Desk</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </main>

      <footer className="max-w-[1120px] w-full mx-auto text-center text-xs text-slate-500 py-4 mt-auto">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>
    </div>
  );
};
