import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Unlock,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { userService } from '../services/userService';
import { isUserAccountDeactivated } from '../utils/adminGovernance';
import { buildMemberProfilePath } from '../utils/memberProfile';
import { optimizeCloudinaryImageUrl } from '../utils/cloudinaryMedia';
import {
  getDisplayNameInitials,
  matchesUserDisplayNameQuery,
  resolveUserDisplayName
} from '../utils/userDisplayName';
import { User } from '../types';
import { AdminLayout } from '../components/admin/AdminLayout';

type UserTab = 'student' | 'faculty';
type VerificationFilter = 'all' | 'verified' | 'unverified' | 'deactivated' | 'restricted';

const formatUserDate = (isoString?: string): string => {
  if (!isoString) return '—';
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

export const AdminUsersPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser } = useApp();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [subscriptionNonce, setSubscriptionNonce] = useState(0);

  const [activeTab, setActiveTab] = useState<UserTab>('student');
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [verificationFilter, setVerificationFilter] = useState<VerificationFilter>('all');

  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [deskJoinRestrictedInput, setDeskJoinRestrictedInput] = useState(false);
  const [messagingRestrictedInput, setMessagingRestrictedInput] = useState(false);
  const [restrictionReasonInput, setRestrictionReasonInput] = useState('');
  const [savingGovernance, setSavingGovernance] = useState(false);
  const [confirmDeactivateOpen, setConfirmDeactivateOpen] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);

    const unsub = onSnapshot(
      collection(db, 'users'),
      snapshot => {
        const fetched: User[] = [];
        snapshot.docs.forEach(d => {
          const data = d.data() as User;
          if (data.isDeleted === true || Boolean(data.deletedAt)) return;
          const role = data.role;
          // Filter out admins from Student and Faculty directories
          if (role !== 'admin') {
            fetched.push({
              ...data,
              id: d.id,
              role: role === 'faculty' ? 'faculty' : 'student'
            });
          }
        });
        setUsers(fetched);
        setLoading(false);
        setLoadError(null);
      },
      err => {
        console.warn('[AdminUsers] Failed to subscribe to /users:', err);
        setLoadError(err.message || 'Unable to load user directory from Firestore.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [subscriptionNonce]);

  const { students, faculty, verifiedCount } = useMemo(() => {
    let sCount = 0;
    let fCount = 0;
    let vCount = 0;

    users.forEach(u => {
      if (u.role === 'faculty') fCount += 1;
      else sCount += 1;

      if (u.emailVerified || u.profileCompleted) {
        vCount += 1;
      }
    });

    return {
      students: users.filter(u => u.role !== 'faculty'),
      faculty: users.filter(u => u.role === 'faculty'),
      verifiedCount: vCount
    };
  }, [users]);

  const currentTabUsers = activeTab === 'faculty' ? faculty : students;

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    currentTabUsers.forEach(u => {
      if (u.department) set.add(u.department.trim());
    });
    return Array.from(set).sort();
  }, [currentTabUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return currentTabUsers.filter(u => {
      const email = (u.email || '').toLowerCase();
      const regNo = (u.regNumber || '').toLowerCase();
      const empId = (u.employeeId || '').toLowerCase();
      const dept = (u.department || '').toLowerCase();

      if (q && !matchesUserDisplayNameQuery(u, q) && !email.includes(q) && !regNo.includes(q) && !empId.includes(q)) {
        return false;
      }

      if (departmentFilter !== 'all' && dept !== departmentFilter.toLowerCase()) {
        return false;
      }

      const isVerified = Boolean(u.emailVerified || u.profileCompleted);
      const isDeactivated = isUserAccountDeactivated(u);
      const isRestricted = Boolean(
        u.restrictions?.deskJoinRestricted || u.restrictions?.messagingRestricted
      );

      if (verificationFilter === 'verified' && !isVerified) return false;
      if (verificationFilter === 'unverified' && isVerified) return false;
      if (verificationFilter === 'deactivated' && !isDeactivated) return false;
      if (verificationFilter === 'restricted' && !isRestricted) return false;

      return true;
    });
  }, [currentTabUsers, searchQuery, departmentFilter, verificationFilter]);

  const activeSelectedUser = useMemo(() => {
    if (!selectedUser) return null;
    return users.find(u => u.id === selectedUser.id) || selectedUser;
  }, [users, selectedUser]);

  const openUserDetail = (user: User) => {
    setSelectedUser(user);
    setDeskJoinRestrictedInput(Boolean(user.restrictions?.deskJoinRestricted));
    setMessagingRestrictedInput(Boolean(user.restrictions?.messagingRestricted));
    setRestrictionReasonInput(user.restrictions?.restrictionReason || '');
    setConfirmDeactivateOpen(false);
    setDrawerOpen(true);
  };

  const handleToggleAccountActivation = async (target: User, nextStatus: 'active' | 'deactivated') => {
    if (savingGovernance) return;
    setSavingGovernance(true);
    setActionBanner(null);

    const targetName = resolveUserDisplayName(target, 'User');
    const adminName = resolveUserDisplayName(currentUser, 'Administrator');

    try {
      await userService.adminUpdateUserGovernance({
        uid: target.id,
        userName: targetName,
        adminUid: auth.currentUser?.uid || currentUser.id,
        adminName,
        accountStatus: nextStatus
      });
      setConfirmDeactivateOpen(false);
      setActionBanner({
        type: 'success',
        text:
          nextStatus === 'deactivated'
            ? `Deactivated account for ${targetName}. User is now signed out and blocked from signing in.`
            : `Reactivated account for ${targetName}.`
      });
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'Unable to update user account status.'
      });
    } finally {
      setSavingGovernance(false);
    }
  };

  const handleSaveRestrictions = async (target: User) => {
    if (savingGovernance) return;
    setSavingGovernance(true);
    setActionBanner(null);
    const targetName = resolveUserDisplayName(target, 'User');
    const adminName = resolveUserDisplayName(currentUser, 'Administrator');

    try {
      await userService.adminUpdateUserGovernance({
        uid: target.id,
        userName: targetName,
        adminUid: auth.currentUser?.uid || currentUser.id,
        adminName,
        restrictions: {
          deskJoinRestricted: deskJoinRestrictedInput,
          messagingRestricted: messagingRestrictedInput,
          restrictionReason: restrictionReasonInput.trim()
        }
      });
      setActionBanner({
        type: 'success',
        text:
          deskJoinRestrictedInput || messagingRestrictedInput
            ? `Saved account restrictions for ${targetName}.`
            : `Cleared all restrictions for ${targetName}.`
      });
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'Unable to update user restrictions.'
      });
    } finally {
      setSavingGovernance(false);
    }
  };

  return (
    <AdminLayout
      title="User Management"
      subtitle="Saveetha Engineering College • Student & Faculty Directory Governance"
    >
      <div className="space-y-6">
        {/* Top Header & Overview */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#14264B] tracking-tight">
              Institutional User Directory
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Live Firestore accounts for registered students and faculty members. Admin accounts are governed separately.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200/70 text-center">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#2563EB]">Total Users</span>
              <span className="text-lg font-extrabold text-[#14264B] tabular-nums">{users.length}</span>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200/70 text-center">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">Verified</span>
              <span className="text-lg font-extrabold text-emerald-800 tabular-nums">{verifiedCount}</span>
            </div>
          </div>
        </section>

        {/* 4 Stat Cards */}
        <section aria-label="User statistics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'Total Students',
              value: students.length,
              caption: 'Registered student accounts',
              icon: GraduationCap,
              iconBg: 'bg-blue-50 text-[#2563EB]'
            },
            {
              label: 'Total Faculty',
              value: faculty.length,
              caption: 'Registered faculty accounts',
              icon: Briefcase,
              iconBg: 'bg-indigo-50 text-indigo-600'
            },
            {
              label: 'Verified Accounts',
              value: verifiedCount,
              caption: 'Email or profile verified',
              icon: UserCheck,
              iconBg: 'bg-emerald-50 text-emerald-600'
            },
            {
              label: 'Departments',
              value: new Set(users.map(u => u.department).filter(Boolean)).size,
              caption: 'Active academic departments',
              icon: Users,
              iconBg: 'bg-sky-50 text-sky-600'
            }
          ].map(card => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">{card.label}</span>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                {loadError ? (
                  <div className="text-xs font-bold text-rose-600">Unavailable</div>
                ) : loading ? (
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

        {/* Load & Action Banners */}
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
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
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

        {/* Tabs & Search Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            {/* Tabs */}
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('student');
                  setDepartmentFilter('all');
                }}
                className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'student'
                    ? 'bg-white text-[#14264B] shadow-xs'
                    : 'text-slate-600 hover:text-[#14264B]'
                }`}
              >
                Students ({students.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('faculty');
                  setDepartmentFilter('all');
                }}
                className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'faculty'
                    ? 'bg-white text-[#14264B] shadow-xs'
                    : 'text-slate-600 hover:text-[#14264B]'
                }`}
              >
                Faculty ({faculty.length})
              </button>
            </div>

            <div className="text-xs text-slate-500 tabular-nums">
              Showing <span className="font-bold text-[#14264B]">{filteredUsers.length}</span> {activeTab} accounts
            </div>
          </div>

          {/* Search & Filters */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={`Search by name, email, ${activeTab === 'student' ? 'Reg No' : 'Faculty ID'}...`}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-10 pr-3 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>

            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={e => setDepartmentFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Departments</option>
              {departmentOptions.map(dept => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by account status"
              value={verificationFilter}
              onChange={e => setVerificationFilter(e.target.value as VerificationFilter)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Account Statuses</option>
              <option value="verified">Verified Only</option>
              <option value="unverified">Pending Verification</option>
              <option value="restricted">Restricted Accounts</option>
              <option value="deactivated">Deactivated Accounts</option>
            </select>
          </div>
        </div>

        {/* Users Table / List */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-10 text-center space-y-3">
            <Users className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-extrabold text-[#14264B]">No {activeTab} accounts found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No users match your current search query or filter criteria. Try clearing filters.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-5">User</th>
                    <th className="py-3.5 px-4">{activeTab === 'student' ? 'Registration No' : 'Faculty ID'}</th>
                    <th className="py-3.5 px-4">Department</th>
                    <th className="py-3.5 px-4">Verification Status</th>
                    <th className="py-3.5 px-4">Joined</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map(u => {
                    const displayName = resolveUserDisplayName(u, 'User');
                    const identifier = activeTab === 'student' ? u.regNumber || '—' : u.employeeId || '—';
                    const isVerified = Boolean(u.emailVerified || u.profileCompleted);
                    const isDeactivated = isUserAccountDeactivated(u);
                    const isRestricted = Boolean(
                      u.restrictions?.deskJoinRestricted || u.restrictions?.messagingRestricted
                    );

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            {u.avatar ? (
                              <img src={optimizeCloudinaryImageUrl(u.avatar)} alt={displayName} loading="lazy" decoding="async" className="w-9 h-9 rounded-xl object-cover border" />
                            ) : (
                              <div className="w-9 h-9 rounded-xl bg-blue-100 text-[#2563EB] text-xs font-bold flex items-center justify-center">
                                {getDisplayNameInitials(displayName, 'U')}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-sm font-extrabold text-[#14264B] truncate">{displayName}</div>
                              <div className="text-xs text-slate-500 truncate">{u.email || 'No email'}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded-md">
                            {identifier}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="text-xs font-semibold text-slate-700">
                            {u.department || '—'}
                          </span>
                          {u.year ? <span className="block text-[11px] text-slate-400">{u.year}</span> : null}
                          {u.designation ? <span className="block text-[11px] text-slate-400">{u.designation}</span> : null}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isDeactivated ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <Lock className="w-3.5 h-3.5" />
                                <span>Deactivated</span>
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
                                  isVerified
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{isVerified ? 'Verified' : 'Pending Verification'}</span>
                              </span>
                            )}
                            {isRestricted && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <ShieldAlert className="w-3 h-3" />
                                <span>Restricted</span>
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600 font-semibold tabular-nums">
                          {formatUserDate(u.updatedAt)}
                        </td>

                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openUserDetail(u)}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold transition-colors cursor-pointer"
                          >
                            Manage & View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="lg:hidden space-y-3">
              {filteredUsers.map(u => {
                const displayName = resolveUserDisplayName(u, 'User');
                const identifier = activeTab === 'student' ? u.regNumber || '—' : u.employeeId || '—';
                const isVerified = Boolean(u.emailVerified || u.profileCompleted);
                const isDeactivated = isUserAccountDeactivated(u);
                const isRestricted = Boolean(
                  u.restrictions?.deskJoinRestricted || u.restrictions?.messagingRestricted
                );

                return (
                  <article key={u.id} className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {u.avatar ? (
                          <img src={optimizeCloudinaryImageUrl(u.avatar)} alt={displayName} loading="lazy" decoding="async" className="w-10 h-10 rounded-xl object-cover border" />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-blue-100 text-[#2563EB] text-xs font-bold flex items-center justify-center">
                            {getDisplayNameInitials(displayName, 'U')}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h4 className="text-sm font-extrabold text-[#14264B] truncate">{displayName}</h4>
                          <p className="text-xs text-slate-500 truncate">{u.email}</p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            isDeactivated
                              ? 'bg-rose-50 text-rose-700'
                              : isVerified
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {isDeactivated ? 'Deactivated' : isVerified ? 'Verified' : 'Pending'}
                        </span>
                        {isRestricted && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800">
                            Restricted
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100">
                      <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">
                          {activeTab === 'student' ? 'Registration No' : 'Faculty ID'}
                        </span>
                        <span className="font-mono font-bold text-slate-700">{identifier}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">Department</span>
                        <span className="font-semibold text-slate-700">{u.department || '—'}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        Joined: {formatUserDate(u.updatedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openUserDetail(u)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                      >
                        Manage & View
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* User Detail Drawer / Modal */}
      {drawerOpen && activeSelectedUser && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => !savingGovernance && setDrawerOpen(false)} />
          <aside className="relative w-full max-w-md bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col z-10 p-6 overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-[#14264B]">User Profile & Governance</h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                disabled={savingGovernance}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-6 space-y-5">
              {(() => {
                const selectedDisplayName = resolveUserDisplayName(activeSelectedUser, 'User');
                return (
                  <div className="text-center space-y-3">
                    {activeSelectedUser.avatar ? (
                      <img src={optimizeCloudinaryImageUrl(activeSelectedUser.avatar)} alt={selectedDisplayName} decoding="async" className="w-20 h-20 rounded-2xl object-cover border-2 border-white shadow-md mx-auto" />
                    ) : (
                      <div className="w-20 h-20 rounded-2xl bg-[#2563EB] text-white text-2xl font-bold flex items-center justify-center mx-auto">
                        {getDisplayNameInitials(selectedDisplayName, 'U')}
                      </div>
                    )}
                    <div>
                      <h4 className="text-lg font-extrabold text-[#14264B]">{selectedDisplayName}</h4>
                      <div className="flex items-center justify-center gap-2 mt-1">
                        <span className="inline-block px-3 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider bg-blue-50 text-[#2563EB]">
                          {activeSelectedUser.role}
                        </span>
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider ${
                            isUserAccountDeactivated(activeSelectedUser)
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isUserAccountDeactivated(activeSelectedUser) ? 'Deactivated' : 'Active'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-3 bg-slate-50 rounded-2xl p-4 border border-slate-100 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium">Email Address</span>
                  <span className="font-bold text-[#14264B]">{activeSelectedUser.email || '—'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium">
                    {activeSelectedUser.role === 'faculty' ? 'Faculty ID' : 'Registration Number'}
                  </span>
                  <span className="font-bold font-mono text-[#14264B]">
                    {activeSelectedUser.role === 'faculty'
                      ? activeSelectedUser.employeeId || '—'
                      : activeSelectedUser.regNumber || '—'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium">Department</span>
                  <span className="font-bold text-[#14264B]">{activeSelectedUser.department || '—'}</span>
                </div>
                {activeSelectedUser.role === 'student' && activeSelectedUser.year && (
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500 font-medium">Year / Class</span>
                    <span className="font-bold text-[#14264B]">{activeSelectedUser.year}</span>
                  </div>
                )}
                {activeSelectedUser.role === 'faculty' && activeSelectedUser.designation && (
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500 font-medium">Designation</span>
                    <span className="font-bold text-[#14264B]">{activeSelectedUser.designation}</span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium">Residential Status</span>
                  <span className="font-bold text-[#14264B]">{activeSelectedUser.residentialStatus || '—'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500 font-medium">Verification Status</span>
                  <span className={`font-bold ${activeSelectedUser.emailVerified ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {activeSelectedUser.emailVerified ? 'Verified' : 'Pending'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const targetPath = buildMemberProfilePath(activeSelectedUser.id, {
                    from: '/admin/users'
                  });
                  setDrawerOpen(false);
                  navigate(targetPath);
                }}
                className="w-full py-2.5 px-4 rounded-2xl bg-[#14264B] hover:bg-[#1e3a6d] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>View Full Public Profile</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              {activeSelectedUser.bio && (
                <div className="space-y-1">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Bio & Notes</span>
                  <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100 leading-relaxed">
                    {activeSelectedUser.bio}
                  </p>
                </div>
              )}

              {/* Account Governance: Activate / Deactivate */}
              <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h5 className="text-xs font-extrabold text-[#14264B] uppercase tracking-wider">
                      Account Access Status
                    </h5>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {isUserAccountDeactivated(activeSelectedUser)
                        ? 'Account is blocked from signing in and joining desks.'
                        : 'Account is currently active with standard access.'}
                    </p>
                  </div>
                </div>

                {isUserAccountDeactivated(activeSelectedUser) ? (
                  <button
                    type="button"
                    disabled={savingGovernance}
                    onClick={() => handleToggleAccountActivation(activeSelectedUser, 'active')}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>{savingGovernance ? 'Updating...' : 'Reactivate Account'}</span>
                  </button>
                ) : !confirmDeactivateOpen ? (
                  <button
                    type="button"
                    disabled={savingGovernance}
                    onClick={() => setConfirmDeactivateOpen(true)}
                    className="w-full py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Deactivate Account</span>
                  </button>
                ) : (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2 text-xs">
                    <p className="font-bold text-rose-800">
                      Deactivating blocks login and active sessions for this user. Confirm?
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={savingGovernance}
                        onClick={() => setConfirmDeactivateOpen(false)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingGovernance}
                        onClick={() => handleToggleAccountActivation(activeSelectedUser, 'deactivated')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        {savingGovernance ? 'Deactivating...' : 'Confirm Deactivate'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Administrative Restrictions */}
              <div className="rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
                <div>
                  <h5 className="font-extrabold text-[#14264B] uppercase tracking-wider">
                    Administrative Restrictions
                  </h5>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Apply targeted restrictions while keeping the user&apos;s workspace readable.
                  </p>
                </div>

                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deskJoinRestrictedInput}
                    onChange={e => setDeskJoinRestrictedInput(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <div>
                    <span className="font-bold text-[#14264B] block">Restrict Desk Joining</span>
                    <span className="text-[11px] text-slate-500">
                      Blocks joining open desks or submitting new desk membership requests.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={messagingRestrictedInput}
                    onChange={e => setMessagingRestrictedInput(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <div>
                    <span className="font-bold text-[#14264B] block">Restrict Campus Messaging</span>
                    <span className="text-[11px] text-slate-500">
                      Disables posting new messages in campus chat channels.
                    </span>
                  </div>
                </label>

                <div className="space-y-1">
                  <label htmlFor="restriction-reason" className="font-bold text-slate-700 block">
                    Restriction Reason (Optional)
                  </label>
                  <input
                    id="restriction-reason"
                    type="text"
                    value={restrictionReasonInput}
                    onChange={e => setRestrictionReasonInput(e.target.value)}
                    placeholder="e.g. Pending departmental clearance"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                  />
                </div>

                <button
                  type="button"
                  disabled={savingGovernance}
                  onClick={() => handleSaveRestrictions(activeSelectedUser)}
                  className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingGovernance ? 'Saving...' : 'Save Restrictions'}
                </button>
              </div>
            </div>

            <div className="mt-auto pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={savingGovernance}
                onClick={() => setDrawerOpen(false)}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold cursor-pointer"
              >
                Close Profile
              </button>
            </div>
          </aside>
        </div>
      )}
    </AdminLayout>
  );
};
