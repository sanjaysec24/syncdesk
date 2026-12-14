import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Briefcase,
  ClipboardList,
  Clock,
  GraduationCap,
  Layers,
  Megaphone,
  ShieldCheck,
  UserCheck,
  Users
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  adminDashboardService,
  deskService,
  presenceService
} from '../services';
import {
  PendingMembershipAlerts,
  UserRoleCounts
} from '../services/adminDashboardService';
import { ActivityLogItem } from '../types';
import { AdminLayout } from '../components/admin/AdminLayout';
import { useUserProfilesMap } from '../hooks/useUserProfilesMap';
import { resolveNameByUid, resolveUserDisplayName } from '../utils/userDisplayName';

interface ManagementModuleCard {
  title: string;
  description: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}

const MANAGEMENT_MODULES: ManagementModuleCard[] = [
  {
    title: 'Desk Management',
    description: 'Create, organize, and govern official AICTE IDEA Lab and institutional desks.',
    path: '/admin/desks',
    icon: Layers,
    accentClass: 'bg-blue-50 text-[#2563EB]'
  },
  {
    title: 'User Management',
    description: 'Inspect student and faculty directory profiles, roles, and account status.',
    path: '/admin/users',
    icon: Users,
    accentClass: 'bg-indigo-50 text-indigo-600'
  },
  {
    title: 'Membership Management',
    description: 'Review and resolve student and faculty desk join requests across workspaces.',
    path: '/admin/memberships',
    icon: UserCheck,
    accentClass: 'bg-emerald-50 text-emerald-600'
  },
  {
    title: 'Platform Analytics',
    description: 'Monitor desk adoption, role distribution, and institutional engagement trends.',
    path: '/admin/analytics',
    icon: BarChart3,
    accentClass: 'bg-amber-50 text-amber-600'
  },
  {
    title: 'Announcements',
    description: 'Publish college-wide updates and workspace notices to students and faculty.',
    path: '/admin/announcements',
    icon: Megaphone,
    accentClass: 'bg-sky-50 text-sky-600'
  },
  {
    title: 'Activity Logs',
    description: 'Audit administrative actions, configuration changes, and security events.',
    path: '/admin/activity',
    icon: ClipboardList,
    accentClass: 'bg-slate-100 text-slate-700'
  }
];

export const AdminDashboardPage: React.FC = () => {
  const { currentUser, verifiedAdminTier } = useApp();

  const [userCounts, setUserCounts] = useState<UserRoleCounts | null>(null);
  const [userCountsError, setUserCountsError] = useState<string | null>(null);

  const [totalDesks, setTotalDesks] = useState<number | null>(null);
  const [desksError, setDesksError] = useState<string | null>(null);

  const [activeUsersCount, setActiveUsersCount] = useState<number | null>(null);
  const [activeUsersError, setActiveUsersError] = useState<string | null>(null);

  const [pendingAlerts, setPendingAlerts] = useState<PendingMembershipAlerts | null>(null);
  const [pendingAlertsError, setPendingAlertsError] = useState<string | null>(null);

  const [recentActivity, setRecentActivity] = useState<ActivityLogItem[] | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);

  useEffect(() => {
    const unsubUsers = adminDashboardService.subscribeToUserRoleCounts(
      counts => {
        setUserCounts(counts);
        setUserCountsError(null);
      },
      err => {
        setUserCountsError(err.message || 'Unable to load user directory counts.');
      }
    );

    const unsubDesks = deskService.subscribeToOfficialDesks(
      desks => {
        setTotalDesks(desks.length);
        setDesksError(null);
      },
      err => {
        setDesksError(err.message || 'Unable to load official desks.');
      }
    );

    const unsubPresence = presenceService.subscribeToActiveUsersCount(
      count => {
        setActiveUsersCount(count);
        setActiveUsersError(null);
      },
      err => {
        setActiveUsersError(err.message || 'Unable to load active user presence.');
      }
    );

    const unsubPending = adminDashboardService.subscribeToPendingMembershipAlerts(
      alerts => {
        setPendingAlerts(alerts);
        setPendingAlertsError(null);
      },
      err => {
        setPendingAlertsError(err.message || 'Unable to load pending membership requests.');
      }
    );

    const unsubActivity = adminDashboardService.subscribeToRecentAdminActivity(
      items => {
        setRecentActivity(items);
        setActivityError(null);
      },
      err => {
        setActivityError(err.message || 'Unable to load recent administrative activity.');
      }
    );

    return () => {
      unsubUsers();
      unsubDesks();
      unsubPresence();
      unsubPending();
      unsubActivity();
    };
  }, []);

  const profilesMap = useUserProfilesMap((recentActivity || []).map(entry => entry.actorUid));

  const isSuperAdmin = verifiedAdminTier === 'super_admin';
  const roleLabel = isSuperAdmin ? 'Super Admin' : 'Regular Admin';
  const displayName = resolveUserDisplayName(currentUser, 'Administrator');

  const statCards = [
    {
      label: 'Total Students',
      value: userCounts ? userCounts.totalStudents : null,
      error: userCountsError,
      caption: 'Authorized student accounts',
      icon: GraduationCap,
      iconBg: 'bg-blue-50 text-[#2563EB]'
    },
    {
      label: 'Total Faculty',
      value: userCounts ? userCounts.totalFaculty : null,
      error: userCountsError,
      caption: 'Authorized faculty accounts',
      icon: Briefcase,
      iconBg: 'bg-indigo-50 text-indigo-600'
    },
    {
      label: 'Total Desks',
      value: totalDesks,
      error: desksError,
      caption: 'Active official desks',
      icon: Layers,
      iconBg: 'bg-sky-50 text-sky-600'
    },
    {
      label: 'Active Users',
      value: activeUsersCount,
      error: activeUsersError,
      caption: 'Heartbeat within 5 minutes',
      icon: Activity,
      iconBg: 'bg-emerald-50 text-emerald-600'
    }
  ];

  return (
    <AdminLayout
      title="Admin Control Center"
      subtitle="Saveetha Engineering College • Workspace Operations & Governance"
    >
      <div className="space-y-6">
        {/* Welcome Banner */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#2563EB]">
              <ShieldCheck className="w-4 h-4" />
              <span>Saveetha Engineering College • {roleLabel}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#14264B] tracking-tight">
              Welcome, {displayName}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              Live institutional overview of registered students, faculty, active official desks, real-time presence, and pending membership requests.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/admin/memberships"
              className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-2"
            >
              <UserCheck className="w-4 h-4" />
              <span>Review Requests</span>
            </Link>
            <Link
              to="/admin/desks"
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold transition-colors inline-flex items-center gap-2"
            >
              <Layers className="w-4 h-4" />
              <span>Manage Desks</span>
            </Link>
          </div>
        </section>

        {/* Four Live Platform Statistics Cards */}
        <section aria-label="Platform statistics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {statCards.map(card => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {card.label}
                  </span>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                </div>

                <div>
                  {card.error ? (
                    <div className="flex items-center gap-1.5 text-rose-600 text-xs font-bold py-1">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Data unavailable</span>
                    </div>
                  ) : card.value === null ? (
                    <div className="h-9 w-20 rounded-lg bg-slate-100 animate-pulse" />
                  ) : (
                    <div className="text-3xl font-extrabold text-[#14264B] tracking-tight tabular-nums">
                      {card.value.toLocaleString()}
                    </div>
                  )}
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    {card.error ? 'Check Firestore permissions or connectivity' : card.caption}
                  </p>
                </div>
              </div>
            );
          })}
        </section>

        {/* Pending Membership Request Alert */}
        <section
          aria-label="Pending membership requests"
          className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 rounded-md">
                  Pending Membership Requests
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#14264B]">
                Desk Membership Approval Queue
              </h3>
              <p className="text-xs sm:text-sm text-slate-600">
                Real-time breakdown of outstanding Student and Faculty requests across active official desks.
              </p>
            </div>

            {pendingAlertsError ? (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Unable to verify pending membership queue.</span>
              </div>
            ) : pendingAlerts === null ? (
              <div className="grid grid-cols-3 gap-3 w-full lg:w-auto">
                <div className="h-16 w-28 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-16 w-28 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-16 w-28 rounded-xl bg-slate-100 animate-pulse" />
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                    <div className="text-[11px] font-bold text-slate-500">Students</div>
                    <div className="text-xl font-extrabold text-[#14264B] tabular-nums">
                      {pendingAlerts.studentPending}
                    </div>
                  </div>
                  <div className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                    <div className="text-[11px] font-bold text-slate-500">Faculty</div>
                    <div className="text-xl font-extrabold text-[#14264B] tabular-nums">
                      {pendingAlerts.facultyPending}
                    </div>
                  </div>
                  <div className="px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200/80 text-center">
                    <div className="text-[11px] font-bold text-[#2563EB]">Combined</div>
                    <div className="text-xl font-extrabold text-[#2563EB] tabular-nums">
                      {pendingAlerts.totalPending}
                    </div>
                  </div>
                </div>

                <Link
                  to="/admin/memberships"
                  className="px-4 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors inline-flex items-center justify-center gap-2 shrink-0"
                >
                  <span>Open Membership Management</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Six Management Module Shortcut Cards */}
        <section aria-label="Management modules" className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-extrabold text-[#14264B]">Management Modules</h3>
              <p className="text-xs text-slate-500">
                Dedicated administrative workspaces for desks, members, communications, and audits.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {MANAGEMENT_MODULES.map(module => {
              const Icon = module.icon;
              return (
                <Link
                  key={module.path}
                  to={module.path}
                  className="group bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:border-[#2563EB]/50 hover:shadow-sm transition-all p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${module.accentClass}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all" />
                  </div>

                  <div>
                    <h4 className="text-sm font-extrabold text-[#14264B] group-hover:text-[#2563EB] transition-colors">
                      {module.title}
                    </h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{module.description}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Recent Admin Activity */}
        <section
          aria-label="Recent admin activity"
          className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#14264B]">Recent Admin Activity</h3>
              <p className="text-xs text-slate-500">
                Latest recorded administrative entries from Firestore audit logs.
              </p>
            </div>
            <Link
              to="/admin/activity"
              className="text-xs font-bold text-[#2563EB] hover:underline inline-flex items-center gap-1 shrink-0"
            >
              <span>View all logs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {activityError ? (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Unable to load activity logs: {activityError}</span>
            </div>
          ) : recentActivity === null ? (
            <div className="space-y-2.5">
              <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
              <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
              <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
            </div>
          ) : recentActivity.length === 0 ? (
            <div className="py-8 px-4 rounded-xl bg-slate-50 border border-slate-200/70 text-center space-y-1.5">
              <ClipboardList className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-[#14264B]">No administrative actions recorded yet.</p>
              <p className="text-xs text-slate-500">
                Audit entries will appear here automatically as administrators manage desks, users, and memberships.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl overflow-hidden">
              {recentActivity.map(entry => (
                <div
                  key={entry.id}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#14264B]">
                      {entry.action}
                      {entry.target ? (
                        <span className="font-semibold text-slate-600"> — {entry.target}</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Administrator:{' '}
                      <span className="font-semibold text-slate-700">
                        {resolveNameByUid(entry.actorUid, profilesMap, entry.userName, 'Administrator')}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 shrink-0 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{entry.timestamp}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
};
