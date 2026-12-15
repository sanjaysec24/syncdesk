import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  MapPin,
  RefreshCw,
  Search,
  UserCheck,
  X
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { membershipService } from '../services/membershipService';
import { formatMembershipTimestamp, toTimestampMillis } from '../utils/membershipAdmin';
import { getDisplayNameInitials, resolveUserDisplayName } from '../utils/userDisplayName';
import { GroupTeam, Role, User } from '../types';
import { AdminLayout } from '../components/admin/AdminLayout';
import { optimizeCloudinaryImageUrl } from '../utils/cloudinaryMedia';

type MembershipTab = 'pending' | 'active' | 'rejected';

interface MembershipRecord {
  id: string;
  deskId: string;
  deskName: string;
  deskCategory: string;
  deskRoom: string;
  deskPolicy: string;
  uid: string;
  userName: string;
  userEmail: string;
  userRole: Role;
  identifier: string;
  department: string;
  status: 'pending' | 'active' | 'rejected';
  requestedAt: unknown;
  reviewedAt?: unknown;
  reviewedByName?: string;
  rejectionReason?: string;
  userProfile: User;
  deskDetails: GroupTeam;
}

export const AdminMembershipsPage: React.FC = () => {
  const { currentUser } = useApp();
  const [desksMap, setDesksMap] = useState<Map<string, GroupTeam>>(new Map());
  const [usersMap, setUsersMap] = useState<Map<string, User>>(new Map());
  const [deskMembersDocs, setDeskMembersDocs] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [subscriptionNonce, setSubscriptionNonce] = useState(0);

  const [activeTab, setActiveTab] = useState<MembershipTab>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [selectedDeskFilter, setSelectedDeskFilter] = useState<string>('all');

  const [actionProcessing, setActionProcessing] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    record: MembershipRecord | null;
    action: 'approve' | 'reject';
  }>({ open: false, record: null, action: 'approve' });
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');

  const [profileRecord, setProfileRecord] = useState<MembershipRecord | null>(null);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);

    let desksReady = false;
    let usersReady = false;
    let membersReady = false;

    const checkReady = () => {
      if (desksReady && usersReady && membersReady) {
        setLoading(false);
      }
    };

    const unsubDesks = onSnapshot(
      collection(db, 'desks'),
      snapshot => {
        const nextMap = new Map<string, GroupTeam>();
        snapshot.docs.forEach(d => {
          nextMap.set(d.id, { id: d.id, ...d.data() } as GroupTeam);
        });
        setDesksMap(nextMap);
        desksReady = true;
        checkReady();
      },
      err => {
        console.warn('[AdminMemberships] Failed to load desks:', err);
        setLoadError(err.message || 'Unable to load desks.');
        setLoading(false);
      }
    );

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      snapshot => {
        const nextMap = new Map<string, User>();
        snapshot.docs.forEach(d => {
          nextMap.set(d.id, { id: d.id, ...d.data() } as User);
        });
        setUsersMap(nextMap);
        usersReady = true;
        checkReady();
      },
      err => {
        console.warn('[AdminMemberships] Failed to load users:', err);
        setLoadError(err.message || 'Unable to load users.');
        setLoading(false);
      }
    );

    const unsubMembers = onSnapshot(
      collection(db, 'deskMembers'),
      snapshot => {
        setDeskMembersDocs(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
        membersReady = true;
        checkReady();
      },
      err => {
        console.warn('[AdminMemberships] Failed to load deskMembers:', err);
        setLoadError(err.message || 'Unable to load desk memberships.');
        setLoading(false);
      }
    );

    return () => {
      unsubDesks();
      unsubUsers();
      unsubMembers();
    };
  }, [subscriptionNonce]);

  const allRecords = useMemo(() => {
    const map = new Map<string, MembershipRecord>();

    const makeRecord = (params: {
      id: string;
      desk: GroupTeam;
      user: User;
      uid: string;
      status: 'pending' | 'active' | 'rejected';
      requestedAt: unknown;
      reviewedAt?: unknown;
      reviewedByName?: string;
      rejectionReason?: string;
    }): MembershipRecord => {
      const role: Role = params.user.role === 'faculty' ? 'faculty' : 'student';
      return {
        id: params.id,
        deskId: params.desk.id,
        deskName: params.desk.name || 'Official Desk',
        deskCategory: params.desk.category || 'Official Desk',
        deskRoom: params.desk.room || 'Campus Workspace',
        deskPolicy: params.desk.joiningPolicy || 'open',
        uid: params.uid,
        userName: resolveUserDisplayName(params.user, 'User'),
        userEmail: params.user.email || '',
        userRole: role,
        identifier: role === 'faculty' ? params.user.employeeId || '—' : params.user.regNumber || '—',
        department: params.user.department || params.desk.department || '—',
        status: params.status,
        requestedAt: params.requestedAt,
        reviewedAt: params.reviewedAt,
        reviewedByName: params.reviewedByName,
        rejectionReason: params.rejectionReason,
        userProfile: params.user,
        deskDetails: params.desk
      };
    };

    // 1. Primary membership records in /deskMembers
    deskMembersDocs.forEach(m => {
      const deskId = String(m.deskId || '');
      const uid = String(m.uid || '');
      if (!deskId || !uid) return;

      const desk = desksMap.get(deskId);
      const user = usersMap.get(uid);
      if (!desk || !user) return;
      if ((user as any).isDeleted === true || Boolean((user as any).deletedAt)) return;

      const status = m.status === 'rejected' ? 'rejected' : m.status === 'pending' ? 'pending' : 'active';
      const key = `${deskId}_${uid}`;
      const userReqEntry = user.pendingMembershipRequests?.[deskId];

      map.set(
        key,
        makeRecord({
          id: m.id || key,
          desk,
          user,
          uid,
          status,
          requestedAt: m.requestedAt || userReqEntry?.requestedAt || m.joinedAt,
          reviewedAt: m.reviewedAt || m.approvedAt || m.rejectedAt || userReqEntry?.reviewedAt,
          reviewedByName: m.approvedByName || m.rejectedByName,
          rejectionReason: m.rejectionReason || userReqEntry?.rejectionReason
        })
      );
    });

    // 2. Pending / rejected requests stored on user docs
    usersMap.forEach((user, uid) => {
      if (user.role === 'admin' || (user as any).isDeleted === true) return;

      const reqMap = user.pendingMembershipRequests;
      if (reqMap && typeof reqMap === 'object') {
        Object.entries(reqMap).forEach(([deskId, reqVal]: [string, any]) => {
          if (!deskId || !reqVal || typeof reqVal !== 'object') return;
          const desk = desksMap.get(deskId);
          if (!desk) return;

          const key = `${deskId}_${uid}`;
          if (!map.has(key)) {
            const status =
              reqVal.status === 'rejected' ? 'rejected' : reqVal.status === 'approved' ? 'active' : 'pending';
            map.set(
              key,
              makeRecord({
                id: reqVal.requestId || key,
                desk,
                user,
                uid,
                status,
                requestedAt: reqVal.requestedAt || user.updatedAt,
                reviewedAt: reqVal.reviewedAt,
                rejectionReason: reqVal.rejectionReason
              })
            );
          }
        });
      }

      if (Array.isArray(user.pendingDeskRequestIds)) {
        user.pendingDeskRequestIds.forEach(deskId => {
          const desk = desksMap.get(deskId);
          if (!desk) return;
          const key = `${deskId}_${uid}`;
          if (!map.has(key)) {
            const isRejected =
              Array.isArray(user.rejectedDeskRequestIds) && user.rejectedDeskRequestIds.includes(deskId);
            map.set(
              key,
              makeRecord({
                id: key,
                desk,
                user,
                uid,
                status: isRejected ? 'rejected' : 'pending',
                requestedAt: user.updatedAt
              })
            );
          }
        });
      }
    });

    // 3. Fallback requests listed directly on desk.pendingRequests
    desksMap.forEach((desk, deskId) => {
      if (!Array.isArray(desk.pendingRequests)) return;
      desk.pendingRequests.forEach(uid => {
        const user = usersMap.get(uid);
        if (!user || user.role === 'admin') return;
        const key = `${deskId}_${uid}`;
        if (!map.has(key)) {
          map.set(
            key,
            makeRecord({
              id: key,
              desk,
              user,
              uid,
              status: 'pending',
              requestedAt: user.updatedAt || desk.updatedAt
            })
          );
        }
      });
    });

    return Array.from(map.values());
  }, [deskMembersDocs, desksMap, usersMap]);

  const { pendingRecords, activeRecords, rejectedRecords } = useMemo(() => {
    const p: MembershipRecord[] = [];
    const a: MembershipRecord[] = [];
    const r: MembershipRecord[] = [];

    allRecords.forEach(rec => {
      if (rec.status === 'pending') p.push(rec);
      else if (rec.status === 'rejected') r.push(rec);
      else a.push(rec);
    });

    const sortByRecency = (x: MembershipRecord, y: MembershipRecord) =>
      (toTimestampMillis(y.reviewedAt) || toTimestampMillis(y.requestedAt)) -
      (toTimestampMillis(x.reviewedAt) || toTimestampMillis(x.requestedAt));

    return {
      pendingRecords: p.sort(sortByRecency),
      activeRecords: a.sort(sortByRecency),
      rejectedRecords: r.sort(sortByRecency)
    };
  }, [allRecords]);

  const currentTabRecords =
    activeTab === 'pending'
      ? pendingRecords
      : activeTab === 'active'
      ? activeRecords
      : rejectedRecords;

  const deskFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    allRecords.forEach(r => {
      map.set(r.deskId, r.deskName);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [allRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return currentTabRecords.filter(rec => {
      const uName = (rec.userName || '').toLowerCase();
      const uEmail = (rec.userEmail || '').toLowerCase();
      const dName = (rec.deskName || '').toLowerCase();
      const ident = (rec.identifier || '').toLowerCase();

      if (q && !uName.includes(q) && !uEmail.includes(q) && !dName.includes(q) && !ident.includes(q)) {
        return false;
      }
      if (roleFilter !== 'all' && rec.userRole !== roleFilter) {
        return false;
      }
      if (selectedDeskFilter !== 'all' && rec.deskId !== selectedDeskFilter) {
        return false;
      }
      return true;
    });
  }, [currentTabRecords, searchQuery, roleFilter, selectedDeskFilter]);

  const openConfirmModal = (record: MembershipRecord, action: 'approve' | 'reject') => {
    if (actionProcessing) return;
    setRejectionReasonInput('');
    setConfirmModal({ open: true, record, action });
  };

  const closeConfirmModal = () => {
    if (actionProcessing) return;
    setRejectionReasonInput('');
    setConfirmModal({ open: false, record: null, action: 'approve' });
  };

  const handleProcessRequest = async (record: MembershipRecord, approve: boolean) => {
    if (actionProcessing) return;
    const membershipKey = `${record.deskId}_${record.uid}`;
    setActionProcessing(membershipKey);
    setActionBanner(null);

    const adminUid = auth.currentUser?.uid || currentUser.id;
    const adminName = resolveUserDisplayName(currentUser, 'Administrator');

    try {
      if (approve) {
        await membershipService.approveDeskMembershipRequest({
          deskId: record.deskId,
          deskName: record.deskName,
          uid: record.uid,
          userName: record.userName,
          role: record.userRole,
          adminUid,
          adminName,
          requestedAt: record.requestedAt
        });
        setActionBanner({
          type: 'success',
          text: `Successfully approved ${record.userName} for "${record.deskName}".`
        });
      } else {
        await membershipService.rejectDeskMembershipRequest({
          deskId: record.deskId,
          deskName: record.deskName,
          uid: record.uid,
          userName: record.userName,
          role: record.userRole,
          adminUid,
          adminName,
          requestedAt: record.requestedAt,
          rejectionReason: rejectionReasonInput.trim() || undefined
        });
        setActionBanner({
          type: 'success',
          text: `Rejected join request for ${record.userName}.`
        });
      }

      setRejectionReasonInput('');
      setConfirmModal({ open: false, record: null, action: 'approve' });
      if (profileRecord && profileRecord.deskId === record.deskId && profileRecord.uid === record.uid) {
        setProfileRecord(null);
      }
    } catch (err: any) {
      console.warn('[AdminMemberships] Failed to process request:', err);
      setActionBanner({
        type: 'error',
        text: err?.message || 'Failed to update membership request.'
      });
    } finally {
      setActionProcessing(null);
    }
  };

  return (
    <AdminLayout
      title="Membership Management"
      subtitle="Saveetha Engineering College • Desk Join Requests & Approvals"
    >
      <div className="space-y-6">
        {/* Header Banner */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#14264B] tracking-tight">
              Desk Membership Requests & Governance
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Review applicant profiles, verify desk policies, and atomically approve or reject membership requests.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200/70 text-center">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-700">Pending</span>
              <span className="text-lg font-extrabold text-amber-800 tabular-nums">{pendingRecords.length}</span>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200/70 text-center">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#2563EB]">Active Members</span>
              <span className="text-lg font-extrabold text-[#14264B] tabular-nums">{activeRecords.length}</span>
            </div>
          </div>
        </section>

        {/* Action Banner */}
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
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl w-full sm:w-auto overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab('pending')}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'pending'
                    ? 'bg-white text-[#14264B] shadow-xs'
                    : 'text-slate-600 hover:text-[#14264B]'
                }`}
              >
                Pending Requests ({pendingRecords.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('active')}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'active'
                    ? 'bg-white text-[#14264B] shadow-xs'
                    : 'text-slate-600 hover:text-[#14264B]'
                }`}
              >
                Approved / Active ({activeRecords.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('rejected')}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'rejected'
                    ? 'bg-white text-[#14264B] shadow-xs'
                    : 'text-slate-600 hover:text-[#14264B]'
                }`}
              >
                Rejected ({rejectedRecords.length})
              </button>
            </div>

            <div className="text-xs text-slate-500 tabular-nums">
              Showing <span className="font-bold text-[#14264B]">{filteredRecords.length}</span> records
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search by user or desk name..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-10 pr-3 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>

            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Roles (Student & Faculty)</option>
              <option value="student">Students Only</option>
              <option value="faculty">Faculty Only</option>
            </select>

            <select
              aria-label="Filter by desk"
              value={selectedDeskFilter}
              onChange={e => setSelectedDeskFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Desks</option>
              {deskFilterOptions.map(desk => (
                <option key={desk.id} value={desk.id}>
                  {desk.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Membership List */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-10 text-center space-y-3">
            <UserCheck className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-extrabold text-[#14264B]">No {activeTab} membership records</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {activeTab === 'pending'
                ? 'There are currently no pending desk join requests requiring review.'
                : 'No memberships match your current filter criteria.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-5">Applicant</th>
                    <th className="py-3.5 px-4">Requested Desk</th>
                    <th className="py-3.5 px-4">Role & ID</th>
                    <th className="py-3.5 px-4">Department</th>
                    <th className="py-3.5 px-4">
                      {activeTab === 'pending' ? 'Requested At' : activeTab === 'active' ? 'Approved At' : 'Reviewed At'}
                    </th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map(rec => {
                    const rowKey = `${rec.deskId}_${rec.uid}`;
                    const isProcessing = actionProcessing === rowKey;
                    const displayDate =
                      activeTab === 'pending' ? rec.requestedAt : rec.reviewedAt || rec.requestedAt;

                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="text-sm font-extrabold text-[#14264B]">{rec.userName}</div>
                          <div className="text-xs text-slate-500">{rec.userEmail}</div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="inline-block text-xs font-bold text-[#2563EB] bg-blue-50 px-2.5 py-1 rounded-md">
                            {rec.deskName}
                          </span>
                          <span className="block text-[11px] text-slate-500 mt-0.5">
                            {rec.deskCategory} · <span className="capitalize">{rec.deskPolicy}</span>
                          </span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="text-xs font-bold text-[#14264B] capitalize">{rec.userRole}</span>
                          <span className="block font-mono text-[11px] text-slate-500">{rec.identifier}</span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-700 font-semibold">
                          {rec.department}
                        </td>

                        <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums">
                          <div>{formatMembershipTimestamp(displayDate)}</div>
                          {rec.status === 'rejected' && rec.rejectionReason && (
                            <div className="text-[11px] text-rose-700 font-medium mt-0.5 max-w-[200px] truncate" title={rec.rejectionReason}>
                              Reason: {rec.rejectionReason}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setProfileRecord(rec)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Profile</span>
                            </button>

                            {activeTab === 'pending' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={Boolean(actionProcessing)}
                                  onClick={() => openConfirmModal(rec, 'approve')}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{isProcessing ? 'Saving...' : 'Approve'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(actionProcessing)}
                                  onClick={() => openConfirmModal(rec, 'reject')}
                                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Reject</span>
                                </button>
                              </>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
                                  rec.status === 'active'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                              >
                                {rec.status === 'active' ? 'Approved & Active' : 'Rejected'}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="lg:hidden space-y-3">
              {filteredRecords.map(rec => {
                const displayDate =
                  activeTab === 'pending' ? rec.requestedAt : rec.reviewedAt || rec.requestedAt;

                return (
                  <article key={rec.id} className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-extrabold text-[#14264B]">{rec.userName}</h4>
                        <p className="text-xs text-slate-500">{rec.userEmail}</p>
                      </div>
                      <span className="text-xs font-bold text-[#2563EB] bg-blue-50 px-2 py-0.5 rounded-md shrink-0">
                        {rec.deskName}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100">
                      <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">Role & ID</span>
                        <span className="font-bold text-[#14264B] capitalize">
                          {rec.userRole} ({rec.identifier})
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">Department</span>
                        <span className="font-semibold text-slate-700">{rec.department}</span>
                      </div>
                    </div>

                    {rec.status === 'rejected' && rec.rejectionReason && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100 text-xs text-rose-800">
                        <span className="font-bold">Reason:</span> {rec.rejectionReason}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatMembershipTimestamp(displayDate)}
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setProfileRecord(rec)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 text-[#14264B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Profile</span>
                        </button>

                        {activeTab === 'pending' ? (
                          <>
                            <button
                              type="button"
                              disabled={Boolean(actionProcessing)}
                              onClick={() => openConfirmModal(rec, 'approve')}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(actionProcessing)}
                              onClick={() => openConfirmModal(rec, 'reject')}
                              className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span
                            className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                              rec.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {rec.status === 'active' ? 'Active' : 'Rejected'}
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Applicant Profile & Desk Preview Drawer */}
      {profileRecord && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setProfileRecord(null)}
          />
          <aside className="relative w-full max-w-md bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col z-10 p-6 overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-[#14264B]">Applicant & Desk Review</h3>
              <button
                type="button"
                onClick={() => setProfileRecord(null)}
                aria-label="Close applicant profile"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-5 space-y-5 flex-1">
              <div className="flex items-center gap-4">
                {profileRecord.userProfile.avatar ? (
                  <img
                    src={optimizeCloudinaryImageUrl(profileRecord.userProfile.avatar)}
                    alt={profileRecord.userName}
                    decoding="async"
                    className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-[#2563EB] text-white text-xl font-bold flex items-center justify-center shrink-0">
                    {getDisplayNameInitials(profileRecord.userName, 'U')}
                  </div>
                )}
                <div className="min-w-0">
                  <h4 className="text-lg font-extrabold text-[#14264B] truncate">{profileRecord.userName}</h4>
                  <p className="text-xs text-slate-500 truncate">{profileRecord.userEmail}</p>
                  <span className="inline-block mt-1 px-2.5 py-0.5 rounded-md bg-blue-50 text-[#2563EB] text-[10px] font-bold uppercase tracking-wider">
                    {profileRecord.userRole}
                  </span>
                </div>
              </div>

              {/* Applicant Details */}
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 space-y-2.5 text-xs">
                <div className="font-extrabold text-[#14264B] uppercase tracking-wider text-[10px]">
                  Applicant Profile
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500">
                    {profileRecord.userRole === 'faculty' ? 'Faculty ID' : 'Registration No'}
                  </span>
                  <span className="font-mono font-bold text-[#14264B]">{profileRecord.identifier}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Department</span>
                  <span className="font-bold text-[#14264B]">{profileRecord.department}</span>
                </div>
                {profileRecord.userProfile.year && (
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500">Academic Year</span>
                    <span className="font-bold text-[#14264B]">{profileRecord.userProfile.year}</span>
                  </div>
                )}
                {profileRecord.userProfile.designation && (
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500">Designation</span>
                    <span className="font-bold text-[#14264B]">{profileRecord.userProfile.designation}</span>
                  </div>
                )}
                {profileRecord.userProfile.phone && (
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500">Phone</span>
                    <span className="font-bold text-[#14264B]">{profileRecord.userProfile.phone}</span>
                  </div>
                )}
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Requested At</span>
                  <span className="font-semibold text-slate-700 tabular-nums">
                    {formatMembershipTimestamp(profileRecord.requestedAt)}
                  </span>
                </div>
              </div>

              {/* Requested Desk Details */}
              <div className="bg-blue-50/50 rounded-2xl p-4 border border-blue-100 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-extrabold text-[#2563EB] uppercase tracking-wider text-[10px]">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Requested Official Desk</span>
                </div>
                <div className="text-sm font-extrabold text-[#14264B]">{profileRecord.deskName}</div>
                <p className="text-slate-600 leading-relaxed">{profileRecord.deskDetails.description}</p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-600">
                  <span>Category: <strong className="text-[#14264B]">{profileRecord.deskCategory}</strong></span>
                  <span className="capitalize">Policy: <strong className="text-[#14264B]">{profileRecord.deskPolicy}</strong></span>
                  {profileRecord.deskDetails.room && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#2563EB]" />
                      {profileRecord.deskDetails.room}
                    </span>
                  )}
                </div>
              </div>

              {profileRecord.rejectionReason && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                  <span className="font-extrabold">Rejection Reason</span>
                  <p>{profileRecord.rejectionReason}</p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center gap-2">
              {profileRecord.status === 'pending' && (
                <>
                  <button
                    type="button"
                    disabled={Boolean(actionProcessing)}
                    onClick={() => openConfirmModal(profileRecord, 'approve')}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Approve Request
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(actionProcessing)}
                    onClick={() => openConfirmModal(profileRecord, 'reject')}
                    className="flex-1 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Reject Request
                  </button>
                </>
              )}
              {profileRecord.status !== 'pending' && (
                <button
                  type="button"
                  onClick={() => setProfileRecord(null)}
                  className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold cursor-pointer"
                >
                  Close Review
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmModal.open && confirmModal.record && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={closeConfirmModal}
          />
          <div className="relative bg-white rounded-3xl shadow-xl border border-slate-100 max-w-md w-full p-6 sm:p-7 space-y-5 z-10 text-center">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
                confirmModal.action === 'approve' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
              }`}
            >
              {confirmModal.action === 'approve' ? <Check className="w-6 h-6" /> : <Ban className="w-6 h-6" />}
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-[#14264B]">
                {confirmModal.action === 'approve' ? 'Approve Membership Request?' : 'Reject Membership Request?'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600">
                You are about to {confirmModal.action}{' '}
                <span className="font-bold text-[#14264B]">{confirmModal.record.userName}</span> for desk{' '}
                <span className="font-bold text-[#2563EB]">{confirmModal.record.deskName}</span>.
              </p>
            </div>

            {confirmModal.action === 'reject' && (
              <div className="text-left space-y-1.5">
                <label htmlFor="membership-rejection-reason" className="block text-xs font-bold text-slate-700">
                  Rejection Reason <span className="text-slate-400 font-medium">(Optional)</span>
                </label>
                <textarea
                  id="membership-rejection-reason"
                  rows={3}
                  value={rejectionReasonInput}
                  onChange={e => setRejectionReasonInput(e.target.value)}
                  placeholder="Provide an optional note explaining why the request was declined..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
                />
              </div>
            )}

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={Boolean(actionProcessing)}
                onClick={closeConfirmModal}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(actionProcessing)}
                onClick={() => handleProcessRequest(confirmModal.record!, confirmModal.action === 'approve')}
                className={`px-5 py-2.5 rounded-xl text-white font-bold text-xs cursor-pointer disabled:opacity-50 ${
                  confirmModal.action === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {actionProcessing
                  ? 'Processing...'
                  : confirmModal.action === 'approve'
                  ? 'Confirm Approval'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
