import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Filter,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  X,
  Check,
  Ban
} from 'lucide-react';
import { collection, onSnapshot, doc, setDoc, updateDoc, deleteDoc, addDoc, getDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { GroupTeam, User, Role } from '../types';
import { AdminLayout } from '../components/admin/AdminLayout';

type MembershipTab = 'pending' | 'active' | 'rejected';

interface MembershipRecord {
  id: string; // membershipId or unique key
  deskId: string;
  deskName: string;
  uid: string;
  userName: string;
  userEmail: string;
  userRole: Role;
  identifier: string; // regNumber or employeeId
  department: string;
  status: 'pending' | 'active' | 'rejected';
  requestedAt: string;
}

const formatMembershipDate = (isoString?: string): string => {
  if (!isoString) return '—';
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const AdminMembershipsPage: React.FC = () => {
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

  // Aggregate memberships & requests into unified records
  const allRecords = useMemo(() => {
    const map = new Map<string, MembershipRecord>();

    // 1. Process deskMembers documents
    deskMembersDocs.forEach(m => {
      const deskId = String(m.deskId || '');
      const uid = String(m.uid || '');
      if (!deskId || !uid) return;

      const desk = desksMap.get(deskId);
      const user = usersMap.get(uid);
      if (!desk || !user) return; // skip orphaned records

      const status = m.status === 'rejected' ? 'rejected' : m.status === 'pending' ? 'pending' : 'active';
      const key = `${deskId}_${uid}`;

      map.set(key, {
        id: m.id || key,
        deskId,
        deskName: desk.name || 'Official Desk',
        uid,
        userName: user.name || 'Unknown User',
        userEmail: user.email || '',
        userRole: (user.role === 'faculty' ? 'faculty' : 'student'),
        identifier: user.role === 'faculty' ? user.employeeId || '—' : user.regNumber || '—',
        department: user.department || desk.department || '—',
        status,
        requestedAt: m.joinedAt || m.requestedAt || new Date().toISOString()
      });
    });

    // 2. Process pending/rejected requests stored in users/{uid}.pendingMembershipRequests or pendingDeskRequestIds
    usersMap.forEach((user, uid) => {
      if (user.role === 'admin') return;

      const reqMap = user.pendingMembershipRequests;
      if (reqMap && typeof reqMap === 'object') {
        Object.entries(reqMap).forEach(([deskId, reqVal]: [string, any]) => {
          if (!deskId || !reqVal || typeof reqVal !== 'object') return;
          const desk = desksMap.get(deskId);
          if (!desk) return;

          const key = `${deskId}_${uid}`;
          if (!map.has(key)) {
            const status = reqVal.status === 'rejected' ? 'rejected' : reqVal.status === 'approved' ? 'active' : 'pending';
            map.set(key, {
              id: reqVal.requestId || key,
              deskId,
              deskName: desk.name || 'Official Desk',
              uid,
              userName: user.name || 'Unknown User',
              userEmail: user.email || '',
              userRole: user.role === 'faculty' ? 'faculty' : 'student',
              identifier: user.role === 'faculty' ? user.employeeId || '—' : user.regNumber || '—',
              department: user.department || desk.department || '—',
              status,
              requestedAt: reqVal.requestedAt || new Date().toISOString()
            });
          }
        });
      }

      if (Array.isArray(user.pendingDeskRequestIds)) {
        user.pendingDeskRequestIds.forEach(deskId => {
          const desk = desksMap.get(deskId);
          if (!desk) return;
          const key = `${deskId}_${uid}`;
          if (!map.has(key)) {
            map.set(key, {
              id: key,
              deskId,
              deskName: desk.name || 'Official Desk',
              uid,
              userName: user.name || 'Unknown User',
              userEmail: user.email || '',
              userRole: user.role === 'faculty' ? 'faculty' : 'student',
              identifier: user.role === 'faculty' ? user.employeeId || '—' : user.regNumber || '—',
              department: user.department || desk.department || '—',
              status: 'pending',
              requestedAt: new Date().toISOString()
            });
          }
        });
      }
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

    return {
      pendingRecords: p.sort((x, y) => Date.parse(y.requestedAt) - Date.parse(x.requestedAt)),
      activeRecords: a.sort((x, y) => Date.parse(y.requestedAt) - Date.parse(x.requestedAt)),
      rejectedRecords: r.sort((x, y) => Date.parse(y.requestedAt) - Date.parse(x.requestedAt))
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

  const handleProcessRequest = async (record: MembershipRecord, approve: boolean) => {
    const membershipId = `${record.deskId}_${record.uid}`;
    setActionProcessing(record.id);
    setActionBanner(null);

    try {
      const now = new Date().toISOString();
      const newStatus = approve ? 'active' : 'rejected';

      // 1. Update /deskMembers document
      await setDoc(
        doc(db, 'deskMembers', membershipId),
        {
          deskId: record.deskId,
          uid: record.uid,
          role: record.userRole,
          status: newStatus,
          joinedAt: approve ? now : undefined,
          reviewedAt: now
        },
        { merge: true }
      );

      // 2. Update user document
      const userRef = doc(db, 'users', record.uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const userData = userSnap.data();
        const pendingReqs = userData.pendingMembershipRequests || {};
        if (pendingReqs[record.deskId]) {
          pendingReqs[record.deskId].status = approve ? 'approved' : 'rejected';
          pendingReqs[record.deskId].reviewedAt = now;
        }

        const pendingList = Array.isArray(userData.pendingDeskRequestIds)
          ? userData.pendingDeskRequestIds.filter((id: string) => id !== record.deskId)
          : [];
        const rejectedList = Array.isArray(userData.rejectedDeskRequestIds)
          ? Array.from(new Set([...userData.rejectedDeskRequestIds, record.deskId]))
          : [record.deskId];

        await updateDoc(userRef, {
          pendingMembershipRequests: pendingReqs,
          pendingDeskRequestIds: pendingList,
          ...(approve ? {} : { rejectedDeskRequestIds: rejectedList }),
          updatedAt: now
        });
      }

      // 3. Record activity log
      const adminName = auth.currentUser?.email || 'Administrator';
      await addDoc(collection(db, 'activityLogs'), {
        action: approve ? 'Approved Desk Membership' : 'Rejected Desk Membership',
        target: `${record.userName} (${record.deskName})`,
        summary: `Administrator ${adminName} ${approve ? 'approved' : 'rejected'} ${record.userName} for desk ${record.deskName}.`,
        deskId: record.deskId,
        deskName: record.deskName,
        actorUid: auth.currentUser?.uid || 'admin',
        userName: adminName,
        userAvatar: '',
        category: 'admin',
        createdAt: now,
        timestamp: now
      });

      setActionBanner({
        type: 'success',
        text: approve
          ? `Successfully approved ${record.userName} for "${record.deskName}".`
          : `Rejected join request for ${record.userName}.`
      });
      setConfirmModal({ open: false, record: null, action: 'approve' });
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
              Review and resolve student and faculty join requests for official institutional desks.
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
            {/* Tabs */}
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

          {/* Search & Filters */}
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

        {/* Membership Table */}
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
                    <th className="py-3.5 px-5">User</th>
                    <th className="py-3.5 px-4">Desk Name</th>
                    <th className="py-3.5 px-4">Role & ID</th>
                    <th className="py-3.5 px-4">Department</th>
                    <th className="py-3.5 px-4">Requested At</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map(rec => {
                    const isProcessing = actionProcessing === rec.id;

                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="text-sm font-extrabold text-[#14264B]">{rec.userName}</div>
                          <div className="text-xs text-slate-500">{rec.userEmail}</div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="text-xs font-bold text-[#2563EB] bg-blue-50 px-2.5 py-1 rounded-md">
                            {rec.deskName}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="text-xs font-bold text-[#14264B] capitalize">{rec.userRole}</span>
                          <span className="block font-mono text-[11px] text-slate-500">{rec.identifier}</span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-700 font-semibold">
                          {rec.department}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-500 tabular-nums">
                          {formatMembershipDate(rec.requestedAt)}
                        </td>

                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          {activeTab === 'pending' ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => setConfirmModal({ open: true, record: rec, action: 'approve' })}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => setConfirmModal({ open: true, record: rec, action: 'reject' })}
                                className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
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
                const isProcessing = actionProcessing === rec.id;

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

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatMembershipDate(rec.requestedAt)}
                      </span>

                      {activeTab === 'pending' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => setConfirmModal({ open: true, record: rec, action: 'approve' })}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => setConfirmModal({ open: true, record: rec, action: 'reject' })}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs font-bold text-slate-600 capitalize">{rec.status}</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmModal.open && confirmModal.record && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setConfirmModal({ open: false, record: null, action: 'approve' })}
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
                You are about to {confirmModal.action} <span className="font-bold text-[#14264B]">{confirmModal.record.userName}</span> for desk <span className="font-bold text-[#2563EB]">{confirmModal.record.deskName}</span>.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal({ open: false, record: null, action: 'approve' })}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(actionProcessing)}
                onClick={() => handleProcessRequest(confirmModal.record!, confirmModal.action === 'approve')}
                className={`px-5 py-2.5 rounded-xl text-white font-bold text-xs cursor-pointer ${
                  confirmModal.action === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {actionProcessing ? 'Processing...' : confirmModal.action === 'approve' ? 'Confirm Approval' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
