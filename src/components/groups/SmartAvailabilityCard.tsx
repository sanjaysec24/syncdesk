import React from 'react';
import { Activity, AlertTriangle, ChevronRight, Clock, RefreshCw, Users } from 'lucide-react';
import { GroupSmartAvailabilitySummary } from '../../utils/groupAvailability';

interface SmartAvailabilityCardProps {
  summary: GroupSmartAvailabilitySummary;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onOpenModal: () => void;
}

export const SmartAvailabilityCard: React.FC<SmartAvailabilityCardProps> = ({
  summary,
  loading,
  error,
  onRetry,
  onOpenModal
}) => {
  return (
    <div className="bg-white rounded-[24px] p-5 sm:p-6 shadow-sm border border-slate-200/80 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EBF7EE] text-[#16A34A] flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-black text-[#101B43] tracking-tight">
                Smart Group Availability
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                  summary.isWithinScheduledHours
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {summary.isWithinScheduledHours ? 'Active Period' : 'Outside Scheduled Hours'}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-semibold mt-0.5">
              Live timetable + presence across this group’s {summary.totalMembers}{' '}
              {summary.totalMembers === 1 ? 'member' : 'members'}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 self-start sm:self-auto">
          <Clock className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
          <span>{summary.periodLabel}</span>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" aria-busy="true">
          <div className="h-20 rounded-2xl bg-slate-100 animate-pulse" />
          <div className="h-20 rounded-2xl bg-slate-100 animate-pulse" />
          <div className="h-20 rounded-2xl bg-slate-100 animate-pulse" />
        </div>
      ) : error ? (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold">Unable to evaluate group availability</div>
              <p className="text-rose-700 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-3.5 py-2 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl p-4 bg-[#EBF7EE] border border-emerald-200/70 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold text-emerald-800 uppercase tracking-wider">
                  Free Now
                </span>
                <div className="text-2xl font-black text-[#16803D] mt-0.5 tabular-nums">
                  {summary.isWithinScheduledHours ? summary.freeCount : '—'}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-white/80 text-[#16803D] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-[#FDF2F2] border border-rose-200/70 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold text-rose-800 uppercase tracking-wider">
                  Busy / In Class
                </span>
                <div className="text-2xl font-black text-[#D92D35] mt-0.5 tabular-nums">
                  {summary.busyCount}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-white/80 text-[#D92D35] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-slate-50 border border-slate-200/80 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                  Away / Offline
                </span>
                <div className="text-2xl font-black text-slate-800 mt-0.5 tabular-nums">
                  {summary.awayCount}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-white text-slate-500 border border-slate-200/70 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-extrabold text-[#14264B]">
                {summary.statusHeadline}
              </p>
              <p className="text-[11px] text-slate-500 font-medium">
                {summary.formattedDateTime} • Only members with a submitted timetable, free slot, and active session count as Free.
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenModal}
              className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold shadow-md shadow-blue-500/20 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <span>Inspect Members & Contact</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </>
      )}
    </div>
  );
};
