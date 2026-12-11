import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Clock,
  Filter,
  GraduationCap,
  Layers,
  RefreshCw,
  TrendingUp,
  UserCheck,
  Users
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { GroupTeam, User, ActivityLogItem } from '../types';
import { AdminLayout } from '../components/admin/AdminLayout';
import { AnalyticsDateRange, computeAdminAnalyticsStats } from '../utils/adminGovernance';

type DateRangeFilter = AnalyticsDateRange;

export const AdminAnalyticsPage: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [desks, setDesks] = useState<GroupTeam[]>([]);
  const [memberships, setMemberships] = useState<any[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);

    let usersReady = false;
    let desksReady = false;
    let membersReady = false;
    let logsReady = false;

    const check = () => {
      if (usersReady && desksReady && membersReady && logsReady) {
        setLoading(false);
      }
    };

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      snapshot => {
        setUsers(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as User)));
        usersReady = true;
        check();
      },
      err => {
        setLoadError(err.message || 'Failed to load user analytics.');
        setLoading(false);
      }
    );

    const unsubDesks = onSnapshot(
      collection(db, 'desks'),
      snapshot => {
        setDesks(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam)));
        desksReady = true;
        check();
      },
      err => {
        setLoadError(err.message || 'Failed to load desk analytics.');
        setLoading(false);
      }
    );

    const unsubMembers = onSnapshot(
      collection(db, 'deskMembers'),
      snapshot => {
        setMemberships(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
        membersReady = true;
        check();
      },
      err => {
        setLoadError(err.message || 'Failed to load membership analytics.');
        setLoading(false);
      }
    );

    const unsubLogs = onSnapshot(
      collection(db, 'activityLogs'),
      snapshot => {
        const logs = snapshot.docs.map(d => {
          const data = d.data();
          return {
            id: d.id,
            userName: data.userName || 'Administrator',
            userAvatar: data.userAvatar || '',
            action: data.action || 'Activity',
            target: data.target || '',
            timestamp: data.timestamp || new Date().toISOString(),
            category: data.category || 'admin'
          } as ActivityLogItem;
        });
        setActivityLogs(logs);
        logsReady = true;
        check();
      },
      err => {
        setLoadError(err.message || 'Failed to load activity analytics.');
        setLoading(false);
      }
    );

    return () => {
      unsubUsers();
      unsubDesks();
      unsubMembers();
      unsubLogs();
    };
  }, [nonce]);

  const analytics = useMemo(() => {
    return computeAdminAnalyticsStats({
      users,
      desks,
      memberships,
      activityLogs,
      dateRange
    });
  }, [users, desks, memberships, activityLogs, dateRange]);

  return (
    <AdminLayout
      title="Platform Analytics"
      subtitle="Saveetha Engineering College • Institutional Insights & Workspace Metrics"
    >
      <div className="space-y-6">
        {/* Header */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#14264B] tracking-tight">
              Real-Time Institutional Analytics
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Aggregated metrics reflecting live Firestore student accounts, faculty directories, official desks, and membership growth.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Analytics time range"
              value={dateRange}
              onChange={e => setDateRange(e.target.value as DateRangeFilter)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-[#14264B] focus:outline-none cursor-pointer"
            >
              <option value="all">All Time</option>
              <option value="30days">Last 30 Days</option>
              <option value="7days">Last 7 Days</option>
            </select>
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700">
              <BarChart3 className="w-4 h-4 text-[#2563EB]" />
              <span>Live Firestore Data</span>
            </div>
          </div>
        </section>

        {loadError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => setNonce(n => n + 1)}
              className="px-3.5 py-2 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* 6 Key Stat Cards */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2, 3, 4, 5].map(i => (
              <div key={i} className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Students</span>
                <div className="text-3xl font-extrabold text-[#14264B] tabular-nums">{analytics.totalStudents}</div>
                <p className="text-[11px] text-slate-500">Registered student accounts</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
                <GraduationCap className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Faculty</span>
                <div className="text-3xl font-extrabold text-[#14264B] tabular-nums">{analytics.totalFaculty}</div>
                <p className="text-[11px] text-slate-500">Registered faculty members</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Briefcase className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Desks</span>
                <div className="text-3xl font-extrabold text-[#14264B] tabular-nums">{analytics.activeDesks}</div>
                <p className="text-[11px] text-slate-500">Out of {analytics.totalDesks} total desks</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <Layers className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Memberships</span>
                <div className="text-3xl font-extrabold text-[#14264B] tabular-nums">{analytics.activeMemberships}</div>
                <p className="text-[11px] text-slate-500">Approved desk participations</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <UserCheck className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Pending Requests</span>
                <div className="text-3xl font-extrabold text-amber-600 tabular-nums">{analytics.pendingMemberships}</div>
                <p className="text-[11px] text-slate-500">Awaiting admin review</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Clock className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Activity Audits</span>
                <div className="text-3xl font-extrabold text-[#14264B] tabular-nums">{analytics.filteredLogsCount}</div>
                <p className="text-[11px] text-slate-500">
                  {dateRange === 'all' ? 'Total logged system actions' : 'Logged actions in range'}
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <Activity className="w-6 h-6" />
              </div>
            </div>
          </div>
        )}

        {/* Desk Popularity & Membership Distribution */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-[#14264B]">Desk Popularity & Membership Distribution</h3>
            <p className="text-xs text-slate-500">
              Ranking of official institutional desks by total active student and faculty memberships.
            </p>
          </div>

          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map(i => (
                <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : analytics.deskPopularity.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">No official desks found in Firestore.</div>
          ) : (
            <div className="space-y-3">
              {analytics.deskPopularity.map((desk, idx) => {
                const maxMembers = Math.max(...analytics.deskPopularity.map(d => d.membersCount), 1);
                const pct = Math.round((desk.membersCount / maxMembers) * 100);

                return (
                  <div key={desk.id} className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#2563EB] tabular-nums">#{idx + 1}</span>
                        <span className="font-extrabold text-[#14264B]">{desk.name}</span>
                        <span className="px-2 py-0.5 rounded bg-white border text-[10px] font-bold text-slate-600">
                          {desk.category}
                        </span>
                      </div>
                      <span className="font-bold text-[#14264B] tabular-nums">{desk.membersCount} members</span>
                    </div>

                    <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                      <div className="bg-[#2563EB] h-full rounded-full transition-all" style={{ width: `${Math.max(pct, 4)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
};
