import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth, db } from '../lib/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { deskService, membershipService } from '../services';
import { GroupTeam, Role, User } from '../types';
import { formatFirestoreErrorMessage } from '../utils/firestoreError';
import {
  buildMemberProfilePath,
  canViewerShowDirectoryPhone
} from '../utils/memberProfile';
import { matchesUserDisplayNameQuery, resolveUserDisplayName } from '../utils/userDisplayName';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { UserAvatar } from '../components/common/UserAvatar';
import {
  Search,
  Users,
  MapPin,
  ArrowRight,
  CheckCircle2,
  UserCheck,
  GraduationCap,
  Phone,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';

export const MembersPage: React.FC = () => {
  const { deskId } = useParams<{ deskId: string }>();
  const { currentUser } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const activeUid = auth.currentUser?.uid || currentUser.id;

  const [officialDesk, setOfficialDesk] = useState<GroupTeam | null>(null);
  const [deskLoaded, setDeskLoaded] = useState(!deskId);
  const [fallbackDesks, setFallbackDesks] = useState<GroupTeam[]>([]);
  const [activeMembershipDeskIds, setActiveMembershipDeskIds] = useState<string[]>([]);
  const [membershipLoaded, setMembershipLoaded] = useState(!deskId);

  // Real-time desk members & user profile records
  const [deskMembershipEntries, setDeskMembershipEntries] = useState<
    Array<{ uid: string; role: Role }>
  >([]);
  const [membersLoaded, setMembersLoaded] = useState(false);
  const [memberProfiles, setMemberProfiles] = useState<User[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [profilesError, setProfilesError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);

  // Filter & Search State
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'faculty' | 'admin' | 'active'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'role'>('name');

  // Load desk and memberships
  useEffect(() => {
    if (!deskId) {
      setDeskLoaded(true);
      setMembershipLoaded(true);
      const unsubOfficial = deskService.subscribeToOfficialDesks(desks => {
        setFallbackDesks(desks);
      });
      const unsubUserMemberships = membershipService.subscribeToUserDeskMemberships(
        activeUid,
        state => {
          setActiveMembershipDeskIds(state.activeDeskIds);
        }
      );
      return () => {
        unsubOfficial();
        unsubUserMemberships();
      };
    }

    setDeskLoaded(false);
    setMembershipLoaded(false);

    const unsubDesk = deskService.subscribeToDeskById(
      deskId,
      desk => {
        setOfficialDesk(desk);
        setDeskLoaded(true);
      },
      () => setDeskLoaded(true)
    );

    const unsubMemberships = membershipService.subscribeToUserDeskMemberships(
      activeUid,
      state => {
        setActiveMembershipDeskIds(state.activeDeskIds);
        setMembershipLoaded(true);
      },
      () => setMembershipLoaded(true)
    );

    return () => {
      unsubDesk();
      unsubMemberships();
    };
  }, [deskId, activeUid]);

  const currentDesk = useMemo(() => {
    if (deskId) return officialDesk;
    if (fallbackDesks.length > 0) {
      const joined = fallbackDesks.find(d => activeMembershipDeskIds.includes(d.id));
      return joined || fallbackDesks[0];
    }
    return null;
  }, [deskId, officialDesk, fallbackDesks, activeMembershipDeskIds]);

  const effectiveDeskId = deskId || currentDesk?.id || '';

  // Subscribe to real-time desk members for effectiveDeskId
  useEffect(() => {
    if (!effectiveDeskId) {
      setDeskMembershipEntries([]);
      setMembersLoaded(true);
      return;
    }

    setMembersLoaded(false);
    const unsubMembers = membershipService.subscribeToDeskMembers(
      effectiveDeskId,
      entries => {
        setDeskMembershipEntries(entries);
        setMembersLoaded(true);
      },
      () => setMembersLoaded(true)
    );

    return () => unsubMembers();
  }, [effectiveDeskId, retryNonce]);

  const mergedUids = useMemo(() => {
    const set = new Set<string>();
    deskMembershipEntries.forEach(e => {
      if (e.uid) set.add(e.uid);
    });
    if (currentDesk?.leaderId) set.add(currentDesk.leaderId);
    if (Array.isArray(currentDesk?.members)) {
      currentDesk.members.forEach(u => {
        if (u) set.add(u);
      });
    }
    return Array.from(set);
  }, [deskMembershipEntries, currentDesk?.leaderId, currentDesk?.members]);

  // Subscribe to real-time user profiles for all merged UIDs
  useEffect(() => {
    if (!membersLoaded) {
      setProfilesLoading(true);
      return;
    }

    if (mergedUids.length === 0) {
      setMemberProfiles([]);
      setProfilesLoading(false);
      setProfilesError('');
      return;
    }

    setProfilesLoading(true);
    setProfilesError('');

    const profileMap = new Map<string, User>();
    const settledUids = new Set<string>();

    const checkDone = (uid: string) => {
      settledUids.add(uid);
      if (settledUids.size >= mergedUids.length) {
        setMemberProfiles(Array.from(profileMap.values()));
        setProfilesLoading(false);
      } else {
        setMemberProfiles(Array.from(profileMap.values()));
      }
    };

    const unsubscribers: Array<() => void> = [];

    mergedUids.forEach(uid => {
      const unsub = onSnapshot(
        doc(db, 'users', uid),
        docSnap => {
          if (docSnap.exists()) {
            profileMap.set(uid, { ...(docSnap.data() as User), id: docSnap.id });
          } else {
            profileMap.delete(uid);
          }
          checkDone(uid);
        },
        err => {
          setProfilesError(
            formatFirestoreErrorMessage(err, 'Unable to load some member profiles.')
          );
          checkDone(uid);
        }
      );
      unsubscribers.push(unsub);
    });

    return () => {
      unsubscribers.forEach(u => u());
    };
  }, [membersLoaded, mergedUids, retryNonce]);

  // Statistics counts
  const totalMembersCount = memberProfiles.length;
  const studentsCount = memberProfiles.filter(u => u.role === 'student').length;
  const facultyCount = memberProfiles.filter(u => u.role === 'faculty').length;
  const activeCount = memberProfiles.filter(u => u.status === 'free').length;

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return memberProfiles
      .filter(u => {
        const matchesSearch =
          !q ||
          matchesUserDisplayNameQuery(u, q) ||
          (u.department || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.regNumber || '').toLowerCase().includes(q) ||
          (u.employeeId || '').toLowerCase().includes(q);

        if (roleFilter === 'active') return matchesSearch && u.status === 'free';
        if (roleFilter !== 'all') {
          return matchesSearch && u.role === roleFilter;
        }
        return matchesSearch;
      })
      .sort((a, b) => {
        if (sortBy === 'name') {
          return resolveUserDisplayName(a, 'User').localeCompare(resolveUserDisplayName(b, 'User'));
        }
        return (a.role || '').localeCompare(b.role || '');
      });
  }, [memberProfiles, searchTerm, roleFilter, sortBy]);

  const fallbackBackPath = deskId ? `/desk/${deskId}` : '/workspace';

  return (
    <div className="min-h-screen bg-[#F6F7FB] font-['Plus_Jakarta_Sans',sans-serif] pb-24 md:pb-12 text-slate-900">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <BackButton fallbackPath={fallbackBackPath} />

        {/* Page Title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <span>Sync Desk</span>
              <span>/</span>
              <span className="text-blue-600 font-extrabold">{currentDesk?.name || 'Workspace'}</span>
              <span>/</span>
              <span className="text-slate-800">Members Directory</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#101B43] tracking-tight">
              Members Directory
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Browse official desk members, view availability status, and connect instantly.
            </p>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-3xl p-6 shadow-2xs border border-slate-200/80 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Total Members</span>
              <h3 className="text-3xl font-black text-slate-900 tabular-nums">
                {profilesLoading ? '—' : totalMembersCount}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Users className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 shadow-2xs border border-slate-200/80 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Students</span>
              <h3 className="text-3xl font-black text-slate-900 tabular-nums">
                {profilesLoading ? '—' : studentsCount}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <GraduationCap className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 shadow-2xs border border-slate-200/80 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Faculty</span>
              <h3 className="text-3xl font-black text-slate-900 tabular-nums">
                {profilesLoading ? '—' : facultyCount}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <UserCheck className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 shadow-2xs border border-slate-200/80 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Currently Free</span>
              <h3 className="text-3xl font-black text-emerald-600 tabular-nums">
                {profilesLoading ? '—' : activeCount}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>
        </div>

        {profilesError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{profilesError}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetryNonce(n => n + 1)}
              className="px-3 py-1.5 rounded-xl bg-white border text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* Search, Filter & Sort Toolbar */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-2xs border border-slate-200/80 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-96">
            <Search className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name, dept, Reg No, Faculty ID..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-11 pr-4 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="flex bg-slate-100 p-1 rounded-2xl overflow-x-auto">
              {(['all', 'student', 'faculty', 'admin', 'active'] as const).map(role => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setRoleFilter(role)}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold capitalize transition-all cursor-pointer ${
                    roleFilter === role ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>

            <select
              aria-label="Sort members"
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              className="bg-slate-50 border border-slate-200 rounded-2xl py-2.5 px-4 text-xs font-extrabold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="name">Sort by Name (A–Z)</option>
              <option value="role">Sort by Role</option>
            </select>
          </div>
        </div>

        {/* Members Grid */}
        {profilesLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2].map(i => (
              <div key={i} className="h-60 rounded-[24px] bg-white border border-slate-200/80 animate-pulse" />
            ))}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 shadow-2xs space-y-3">
            <Users className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-extrabold text-[#101B43]">No members found</h3>
            <p className="text-xs text-slate-500">Try adjusting your search query or filter criteria.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredUsers.map(user => {
              const isFree = user.status === 'free';
              const isFaculty = user.role === 'faculty';
              const identityStr = isFaculty
                ? user.employeeId
                  ? `Faculty ID: ${user.employeeId}`
                  : null
                : user.regNumber
                ? `Reg No: ${user.regNumber}`
                : null;
              const showPhoneAction = canViewerShowDirectoryPhone(user);
              const profilePath = buildMemberProfilePath(user.id, {
                deskId: deskId || undefined,
                from: location.pathname
              });
              const locationLabel = user.currentLocation?.trim();
              const displayName = resolveUserDisplayName(user, 'User');

              return (
                <div
                  key={user.id}
                  role="link"
                  tabIndex={0}
                  onClick={() => navigate(profilePath)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(profilePath);
                    }
                  }}
                  aria-label={`View profile of ${displayName}`}
                  className="bg-white rounded-[24px] p-6 shadow-sm border border-slate-200/80 hover:border-blue-300 transition-all cursor-pointer group flex flex-col justify-between gap-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="relative">
                        <UserAvatar
                          src={user.avatar}
                          name={displayName}
                          className="w-16 h-16 border-2 border-white shadow-md group-hover:scale-105 transition-transform"
                          iconClassName="w-7 h-7"
                          roundedClassName="rounded-2xl"
                        />
                        <span
                          className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white ${
                            isFree ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          title={user.status}
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                            user.role === 'admin'
                              ? 'bg-pink-50 text-pink-700 border-pink-100'
                              : isFaculty
                              ? 'bg-purple-50 text-purple-700 border-purple-100'
                              : 'bg-blue-50 text-blue-700 border-blue-100'
                          }`}
                        >
                          {user.role}
                        </span>

                        {showPhoneAction && user.phone && (
                          <a
                            href={`tel:${user.phone.trim()}`}
                            onClick={e => e.stopPropagation()}
                            className="w-9 h-9 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center transition-colors shadow-2xs"
                            aria-label={`Call ${displayName}`}
                            title={`Call ${user.phone}`}
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1">
                        {displayName}
                      </h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5 line-clamp-1">
                        {user.department || 'Saveetha Engineering College'}
                      </p>
                      {identityStr && (
                        <p className="text-[11px] font-mono text-slate-600 mt-0.5">{identityStr}</p>
                      )}
                      {!isFaculty && user.year && (
                        <p className="text-[11px] text-blue-600 font-extrabold mt-0.5">{user.year}</p>
                      )}
                      {isFaculty && user.designation && (
                        <p className="text-[11px] text-purple-600 font-extrabold mt-0.5">{user.designation}</p>
                      )}
                    </div>

                    {user.bio && (
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{user.bio}</p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
                    {locationLabel ? (
                      <div className="flex items-center gap-1.5 text-slate-500 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="truncate">{locationLabel}</span>
                      </div>
                    ) : (
                      <span className="text-slate-400 font-medium truncate">
                        {isFaculty ? 'Faculty Member' : 'Student Member'}
                      </span>
                    )}
                    <span className="font-extrabold text-blue-600 flex items-center gap-1 group-hover:translate-x-1 transition-transform shrink-0">
                      <span>View Profile</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
};
