import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ClipboardList,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ActivityLogItem } from '../types';
import { AdminLayout } from '../components/admin/AdminLayout';
import { useUserProfilesMap } from '../hooks/useUserProfilesMap';
import {
  getDisplayNameInitials,
  isValidSnapshotDisplayName,
  resolveNameByUid,
  sanitizeFullNameInput
} from '../utils/userDisplayName';

export const AdminActivityLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  useEffect(() => {
    setLoading(true);
    setLoadError(null);

    const unsub = onSnapshot(
      collection(db, 'activityLogs'),
      snapshot => {
        const list = snapshot.docs.map(d => {
          const data = d.data();
          const rawName = isValidSnapshotDisplayName(data.userName)
            ? sanitizeFullNameInput(String(data.userName))
            : 'Administrator';
          return {
            id: d.id,
            actorUid: typeof data.actorUid === 'string' ? data.actorUid : '',
            userName: rawName,
            userAvatar: data.userAvatar || '',
            action: data.action || 'Administrative Action',
            target: data.target || '',
            timestamp: data.timestamp || new Date().toISOString(),
            category: data.category || 'admin'
          } as ActivityLogItem;
        }).sort((a, b) => Date.parse(b.timestamp || '') - Date.parse(a.timestamp || ''));

        setLogs(list);
        setLoading(false);
        setLoadError(null);
      },
      err => {
        setLoadError(err.message || 'Unable to load activity logs.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [nonce]);

  const profilesMap = useUserProfilesMap(logs.map(log => log.actorUid));

  const resolvedLogs = useMemo(
    () =>
      logs.map(log => ({
        ...log,
        userName: resolveNameByUid(log.actorUid, profilesMap, log.userName, 'Administrator')
      })),
    [logs, profilesMap]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resolvedLogs.filter(item => {
      const u = (item.userName || '').toLowerCase();
      const a = (item.action || '').toLowerCase();
      const t = (item.target || '').toLowerCase();
      if (q && !u.includes(q) && !a.includes(q) && !t.includes(q)) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [resolvedLogs, searchQuery, categoryFilter]);

  return (
    <AdminLayout
      title="Activity Logs"
      subtitle="Saveetha Engineering College • Security Audit Trail & System Events"
    >
      <div className="space-y-6">
        {/* Header */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#14264B] tracking-tight">
              Administrative Audit Trail
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Immutable log records of admin desk operations, membership reviews, account provisioning, and security events.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
              Immutable Records
            </span>
          </div>
        </section>

        {loadError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => setNonce(n => n + 1)}
              className="px-3 py-1.5 rounded-lg bg-white border text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by action, target, or admin..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-10 pr-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
            />
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Categories</option>
              <option value="admin">Admin Operations</option>
              <option value="security">Security & Accounts</option>
              <option value="timetable">Timetable</option>
              <option value="group">Group / Workspace</option>
            </select>
            <span className="text-xs text-slate-500 tabular-nums">
              Showing <span className="font-bold text-[#14264B]">{filteredLogs.length}</span> logs
            </span>
          </div>
        </div>

        {/* Logs List */}
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-10 text-center space-y-3">
            <ClipboardList className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-extrabold text-[#14264B]">No activity logs found</h3>
            <p className="text-xs text-slate-500">Administrative actions will be recorded here automatically.</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs divide-y divide-slate-100 overflow-hidden">
            {filteredLogs.map(log => (
              <div key={log.id} className="p-4 sm:p-5 flex items-start gap-4 hover:bg-slate-50/70 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0 font-bold text-xs">
                  {getDisplayNameInitials(log.userName, 'A')}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs sm:text-sm font-extrabold text-[#14264B]">{log.userName}</h4>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-600 uppercase">
                        {log.category}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5" /> {log.timestamp}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700">
                    <span className="font-bold text-[#2563EB]">{log.action}</span>
                    {log.target ? <span className="text-slate-600"> — {log.target}</span> : null}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
};
