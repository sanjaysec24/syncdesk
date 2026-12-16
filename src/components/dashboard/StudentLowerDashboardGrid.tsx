import React from 'react';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  Inbox,
  Layers,
  Search,
  Settings,
  User as UserIcon,
  Users,
  Zap
} from 'lucide-react';
import {
  StudentActivityIconType,
  StudentDashboardOverview,
  StudentRecentActivityItem
} from '../../utils/studentDashboard';

interface StudentLowerDashboardGridProps {
  overview: StudentDashboardOverview;
  recentActivities: StudentRecentActivityItem[];
  loading: boolean;
  onExploreDesks: () => void;
  onOpenTimetable: () => void;
  onOpenMembers: () => void;
  onOpenProfile: () => void;
  onNavigateActivity: (path: string) => void;
}

const renderActivityIcon = (iconType: StudentActivityIconType) => {
  switch (iconType) {
    case 'desk':
      return (
        <div className="w-9 h-9 rounded-full md:rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
        </div>
      );
    case 'timetable':
      return (
        <div className="w-9 h-9 rounded-full md:rounded-xl bg-blue-50 border border-blue-100 text-[#2563EB] flex items-center justify-center shrink-0">
          <Calendar className="w-4 h-4" aria-hidden="true" />
        </div>
      );
    case 'profile':
      return (
        <div className="w-9 h-9 rounded-full md:rounded-xl bg-violet-50 border border-violet-100 text-violet-600 flex items-center justify-center shrink-0">
          <UserIcon className="w-4 h-4" aria-hidden="true" />
        </div>
      );
    case 'notification':
    default:
      return (
        <div className="w-9 h-9 rounded-full md:rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
          <Bell className="w-4 h-4" aria-hidden="true" />
        </div>
      );
  }
};

export const StudentLowerDashboardGrid: React.FC<StudentLowerDashboardGridProps> = ({
  overview,
  recentActivities,
  loading,
  onExploreDesks,
  onOpenTimetable,
  onOpenMembers,
  onOpenProfile,
  onNavigateActivity
}) => {
  return (
    <>
      {/* ==================== MOBILE LOWER SECTIONS (< 768px) ==================== */}
      <div className="md:hidden space-y-3.5">
        {/* 1. Quick Overview (4 compact pastel icon-led metric cards) */}
        <section
          aria-label="Quick Overview"
          className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_4px_18px_rgba(20,38,75,0.04)] p-3.5 space-y-2.5"
        >
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <h2 className="text-sm font-extrabold text-[#14264B] tracking-tight">
              Quick Overview
            </h2>
          </div>

          <div className="grid grid-cols-2 min-[360px]:grid-cols-[1fr_1fr_1fr_1.22fr] gap-1.5 min-[390px]:gap-2">
            {/* My Desks */}
            <div className="rounded-xl bg-[#F4F8FF] border border-blue-100/80 p-1.5 min-[390px]:p-2 min-w-0 flex flex-col justify-between">
              <div className="flex items-center gap-1 min-w-0">
                <div className="w-5 h-5 min-[390px]:w-6 min-[390px]:h-6 rounded-md bg-white border border-blue-100/70 text-[#2563EB] flex items-center justify-center shrink-0">
                  <Layers className="w-3 h-3 min-[390px]:w-3.5 min-[390px]:h-3.5" aria-hidden="true" />
                </div>
                <span className="text-xs min-[390px]:text-sm font-extrabold text-[#14264B] tabular-nums leading-none">
                  {loading ? '—' : overview.myDesksCount}
                </span>
              </div>
              <div className="text-[9.5px] min-[390px]:text-[10.5px] font-medium text-slate-600 leading-tight mt-1.5">
                My Desks
              </div>
            </div>

            {/* Desk Members */}
            <div className="rounded-xl bg-[#F7F4FF] border border-violet-100/80 p-1.5 min-[390px]:p-2 min-w-0 flex flex-col justify-between">
              <div className="flex items-center gap-1 min-w-0">
                <div className="w-5 h-5 min-[390px]:w-6 min-[390px]:h-6 rounded-md bg-white border border-violet-100/70 text-[#6D28D9] flex items-center justify-center shrink-0">
                  <Users className="w-3 h-3 min-[390px]:w-3.5 min-[390px]:h-3.5" aria-hidden="true" />
                </div>
                <span className="text-xs min-[390px]:text-sm font-extrabold text-[#14264B] tabular-nums leading-none">
                  {loading ? '—' : overview.deskMembersCount}
                </span>
              </div>
              <div className="text-[9.5px] min-[390px]:text-[10.5px] font-medium text-slate-600 leading-tight mt-1.5">
                Desk Members
              </div>
            </div>

            {/* Pending Requests */}
            <div className="rounded-xl bg-[#FFF9F2] border border-amber-100/90 p-1.5 min-[390px]:p-2 min-w-0 flex flex-col justify-between">
              <div className="flex items-center gap-1 min-w-0">
                <div className="w-5 h-5 min-[390px]:w-6 min-[390px]:h-6 rounded-md bg-white border border-amber-100/70 text-[#D97706] flex items-center justify-center shrink-0">
                  <Inbox className="w-3 h-3 min-[390px]:w-3.5 min-[390px]:h-3.5" aria-hidden="true" />
                </div>
                <span className="text-xs min-[390px]:text-sm font-extrabold text-[#14264B] tabular-nums leading-none">
                  {loading ? '—' : overview.pendingRequestsCount}
                </span>
              </div>
              <div className="text-[9.5px] min-[390px]:text-[10.5px] font-medium text-slate-600 leading-tight mt-1.5">
                Pending Requests
              </div>
            </div>

            {/* Timetable Status */}
            <button
              type="button"
              onClick={onOpenTimetable}
              className="rounded-xl bg-[#F0FDF6] border border-emerald-100/90 hover:border-emerald-200 p-1.5 min-[390px]:p-2 min-w-0 flex flex-col justify-between text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <div className="flex items-center gap-1 min-w-0 w-full">
                <div className="w-5 h-5 min-[390px]:w-6 min-[390px]:h-6 rounded-md bg-white border border-emerald-100/70 text-[#16A34A] flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-3 h-3 min-[390px]:w-3.5 min-[390px]:h-3.5" aria-hidden="true" />
                </div>
                <span
                  className={`text-[11px] min-[390px]:text-xs font-extrabold leading-none whitespace-nowrap ${
                    overview.isTimetableReady ? 'text-[#16A34A]' : 'text-amber-700'
                  }`}
                >
                  {loading ? '—' : overview.timetableStatusLabel}
                </span>
              </div>
              <div className="text-[9.5px] min-[390px]:text-[10.5px] font-medium text-slate-600 leading-tight mt-1.5">
                Timetable Status
              </div>
            </button>
          </div>
        </section>

        {/* 2. Quick Access (4 compact action tiles) */}
        <section
          aria-label="Quick Access"
          className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_4px_18px_rgba(20,38,75,0.04)] p-3.5 space-y-2.5"
        >
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <h2 className="text-sm font-extrabold text-[#14264B] tracking-tight">
              Quick Access
            </h2>
          </div>

          <div className="grid grid-cols-2 min-[360px]:grid-cols-4 gap-1.5 min-[390px]:gap-2">
            <button
              type="button"
              onClick={onExploreDesks}
              className="rounded-xl bg-[#F6F9FF] hover:bg-[#EDF3FF] border border-blue-100/80 py-2.5 px-1 flex flex-col items-center justify-center text-center gap-1.5 min-h-[66px] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Search className="w-[18px] h-[18px] text-[#2563EB] shrink-0" aria-hidden="true" />
              <span className="text-[10px] min-[390px]:text-[11px] font-bold text-[#14264B] leading-tight">
                Discover Desks
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenTimetable}
              className="rounded-xl bg-[#F6F9FF] hover:bg-[#EDF3FF] border border-blue-100/80 py-2.5 px-1 flex flex-col items-center justify-center text-center gap-1.5 min-h-[66px] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Calendar className="w-[18px] h-[18px] text-[#2563EB] shrink-0" aria-hidden="true" />
              <span className="text-[10px] min-[390px]:text-[11px] font-bold text-[#14264B] leading-tight">
                My Timetable
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenMembers}
              className="rounded-xl bg-[#F6F9FF] hover:bg-[#EDF3FF] border border-blue-100/80 py-2.5 px-1 flex flex-col items-center justify-center text-center gap-1.5 min-h-[66px] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Users className="w-[18px] h-[18px] text-[#2563EB] shrink-0" aria-hidden="true" />
              <span className="text-[10px] min-[390px]:text-[11px] font-bold text-[#14264B] leading-tight">
                My Members
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenProfile}
              className="rounded-xl bg-[#F6F9FF] hover:bg-[#EDF3FF] border border-blue-100/80 py-2.5 px-1 flex flex-col items-center justify-center text-center gap-1.5 min-h-[66px] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Settings className="w-[18px] h-[18px] text-[#2563EB] shrink-0" aria-hidden="true" />
              <span className="text-[10px] min-[390px]:text-[11px] font-bold text-[#14264B] leading-tight">
                Profile Settings
              </span>
            </button>
          </div>
        </section>

        {/* 3. Recent Activity */}
        <section
          aria-label="Recent Activity"
          className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_4px_18px_rgba(20,38,75,0.04)] p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-extrabold text-[#14264B] tracking-tight">
                Recent Activity
              </h2>
            </div>

            {recentActivities.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateActivity('/activity')}
                className="text-xs font-bold text-[#2563EB] hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {loading ? (
            <div className="h-14 rounded-xl bg-slate-100/80 animate-pulse" />
          ) : recentActivities.length > 0 ? (
            <div className="space-y-2">
              {recentActivities.slice(0, 3).map(item => {
                const targetPath = item.linkTo;
                if (targetPath) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigateActivity(targetPath)}
                      className="w-full text-left flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#FAFBFD] hover:bg-[#F3F7FF] border border-slate-200/70 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {renderActivityIcon(item.iconType)}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#14264B] truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums truncate">
                            {item.formattedTime}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    </button>
                  );
                }

                return (
                  <div
                    key={item.id}
                    className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-[#FAFBFD] border border-slate-200/70"
                  >
                    {renderActivityIcon(item.iconType)}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#14264B] truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums truncate">
                        {item.formattedTime}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl bg-[#FAFBFD] border border-slate-200/60 p-4 text-center space-y-1">
              <p className="text-xs font-bold text-slate-700">No recent activity yet</p>
              <p className="text-[11px] text-slate-500">
                Your desk joins and timetable updates will appear here.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* ==================== DESKTOP 3-COLUMN GRID (>= 768px — 100% preserved) ==================== */}
      <section
        aria-label="Dashboard Summary, Shortcuts, and Activity"
        className="hidden md:grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch"
      >
        {/* Column 1 — Quick Overview (2x2 Grid) */}
        <div className="bg-white rounded-[24px] border border-slate-200/80 shadow-[0_4px_20px_rgba(20,38,75,0.04)] p-5 flex flex-col justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#14264B] tracking-tight">
              Quick Overview
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-4 flex-1">
            {/* Stat 1: My Desks */}
            <div className="rounded-2xl bg-[#F4F8FF] border border-blue-100/80 p-3 sm:p-3.5 flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white border border-blue-100/70 text-[#2563EB] shadow-2xs flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-lg sm:text-xl font-extrabold text-[#14264B] tabular-nums leading-tight">
                  {loading ? '—' : overview.myDesksCount}
                </div>
                <div className="text-[11px] font-medium text-slate-600 leading-tight">
                  My Desks
                </div>
              </div>
            </div>

            {/* Stat 2: Desk Members */}
            <div className="rounded-2xl bg-[#F7F4FF] border border-violet-100/80 p-3 sm:p-3.5 flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white border border-violet-100/70 text-[#6D28D9] shadow-2xs flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-lg sm:text-xl font-extrabold text-[#14264B] tabular-nums leading-tight">
                  {loading ? '—' : overview.deskMembersCount}
                </div>
                <div className="text-[11px] font-medium text-slate-600 leading-tight">
                  Desk Members
                </div>
              </div>
            </div>

            {/* Stat 3: Pending Requests */}
            <div className="rounded-2xl bg-[#FFF9F2] border border-amber-100/90 p-3 sm:p-3.5 flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white border border-amber-100/70 text-[#D97706] shadow-2xs flex items-center justify-center shrink-0">
                <Inbox className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-lg sm:text-xl font-extrabold text-[#14264B] tabular-nums leading-tight">
                  {loading ? '—' : overview.pendingRequestsCount}
                </div>
                <div className="text-[11px] font-medium text-slate-600 leading-tight">
                  Pending Requests
                </div>
              </div>
            </div>

            {/* Stat 4: Timetable Status */}
            <button
              type="button"
              onClick={onOpenTimetable}
              className="rounded-2xl bg-[#F0FDF6] border border-emerald-100/90 hover:border-emerald-200 p-3 sm:p-3.5 flex items-center gap-2.5 min-w-0 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <div className="w-9 h-9 rounded-xl bg-white border border-emerald-100/70 text-[#16A34A] shadow-2xs flex items-center justify-center shrink-0">
                <CalendarCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div
                  className={`text-base sm:text-lg font-extrabold leading-tight truncate ${
                    overview.isTimetableReady ? 'text-[#16A34A]' : 'text-amber-700'
                  }`}
                >
                  {loading ? '—' : overview.timetableStatusLabel}
                </div>
                <div className="text-[11px] font-medium text-slate-600 leading-tight">
                  Timetable Status
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Column 2 — Quick Access (2x2 Grid) */}
        <div className="bg-white rounded-[24px] border border-slate-200/80 shadow-[0_4px_20px_rgba(20,38,75,0.04)] p-5 flex flex-col justify-between">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#14264B] tracking-tight">
              Quick Access
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-4 flex-1">
            <button
              type="button"
              onClick={onExploreDesks}
              className="rounded-2xl bg-[#F6F9FF] hover:bg-[#EDF3FF] border border-blue-100/70 hover:border-blue-200 p-3.5 flex flex-col items-center justify-center text-center gap-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Search className="w-5 h-5 text-[#2563EB] shrink-0" aria-hidden="true" />
              <span className="text-xs sm:text-sm font-bold text-[#14264B] leading-tight">
                Discover Desks
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenTimetable}
              className="rounded-2xl bg-[#F6F9FF] hover:bg-[#EDF3FF] border border-blue-100/70 hover:border-blue-200 p-3.5 flex flex-col items-center justify-center text-center gap-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Calendar className="w-5 h-5 text-[#2563EB] shrink-0" aria-hidden="true" />
              <span className="text-xs sm:text-sm font-bold text-[#14264B] leading-tight">
                My Timetable
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenMembers}
              className="rounded-2xl bg-[#F6F9FF] hover:bg-[#EDF3FF] border border-blue-100/70 hover:border-blue-200 p-3.5 flex flex-col items-center justify-center text-center gap-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Users className="w-5 h-5 text-[#2563EB] shrink-0" aria-hidden="true" />
              <span className="text-xs sm:text-sm font-bold text-[#14264B] leading-tight">
                My Members
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenProfile}
              className="rounded-2xl bg-[#F6F9FF] hover:bg-[#EDF3FF] border border-blue-100/70 hover:border-blue-200 p-3.5 flex flex-col items-center justify-center text-center gap-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Settings className="w-5 h-5 text-[#2563EB] shrink-0" aria-hidden="true" />
              <span className="text-xs sm:text-sm font-bold text-[#14264B] leading-tight">
                Profile Settings
              </span>
            </button>
          </div>
        </div>

        {/* Column 3 — Recent Activity (Vertical List) */}
        <div className="bg-white rounded-[24px] border border-slate-200/80 shadow-[0_4px_20px_rgba(20,38,75,0.04)] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#14264B] tracking-tight">
                Recent Activity
              </h2>
            </div>
            {recentActivities.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateActivity('/activity')}
                className="text-xs font-bold text-[#2563EB] hover:text-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View All
              </button>
            )}
          </div>

          <div className="mt-4 flex-1 flex flex-col justify-start gap-2.5">
            {loading ? (
              <div className="space-y-2.5">
                <div className="h-14 rounded-2xl bg-slate-100/80 animate-pulse" />
                <div className="h-14 rounded-2xl bg-slate-100/80 animate-pulse" />
              </div>
            ) : recentActivities.length > 0 ? (
              recentActivities.map(item => {
                const targetPath = item.linkTo;
                if (targetPath) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigateActivity(targetPath)}
                      className="w-full text-left flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#FAFBFD] hover:bg-[#F3F7FF] border border-slate-200/70 hover:border-blue-200 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {renderActivityIcon(item.iconType)}
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-[#14264B] truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums truncate">
                            {item.formattedTime}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    </button>
                  );
                }

                return (
                  <div
                    key={item.id}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-[#FAFBFD] border border-slate-200/70"
                  >
                    {renderActivityIcon(item.iconType)}
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[#14264B] truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums truncate">
                        {item.formattedTime}
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center rounded-2xl bg-[#FAFBFD] border border-slate-200/60 p-5 space-y-1.5">
                <Clock className="w-6 h-6 text-slate-300" aria-hidden="true" />
                <p className="text-xs font-bold text-slate-700">No recent activity yet</p>
                <p className="text-[11px] text-slate-500">
                  Your desk joins and timetable updates will appear here.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
};
