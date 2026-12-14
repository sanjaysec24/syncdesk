import React from 'react';
import { Activity, AlertTriangle, Clock, RefreshCw } from 'lucide-react';
import { GroupSmartAvailabilitySummary, DayOfWeek, DAYS_OF_WEEK, GROUP_PERIOD_SLOTS } from '../../utils/groupAvailability';
import { TimetableSlotMeta } from '../../services/availabilityService';

interface SmartAvailabilityCardProps {
  summary: GroupSmartAvailabilitySummary;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onSelectCell: (day: DayOfWeek, slot: TimetableSlotMeta) => void;
}

export const SmartAvailabilityCard: React.FC<SmartAvailabilityCardProps> = ({
  summary,
  loading,
  error,
  onRetry,
  onSelectCell
}) => {
  return (
    <div className="bg-white rounded-[24px] p-5 sm:p-6 shadow-sm border border-slate-200/80 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EBF7EE] text-[#16A34A] flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-black text-[#101B43] tracking-tight">
                Smart Group Availability Timetable
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                  summary.isWithinScheduledHours
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {summary.isWithinScheduledHours ? summary.periodLabel : 'Outside Scheduled Hours'}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-semibold mt-0.5">
              Weekly schedule matrix across this group’s {summary.totalMembers}{' '}
              {summary.totalMembers === 1 ? 'member' : 'members'} (Click any cell to inspect members)
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 self-start sm:self-auto">
          <Clock className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
          <span>{summary.formattedDateTime}</span>
        </div>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-slate-100 animate-pulse" aria-busy="true" />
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
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-extrabold text-slate-700 uppercase tracking-wider">
                  <th className="py-3 px-3.5 text-slate-600 w-28">Day / Period</th>
                  {GROUP_PERIOD_SLOTS.map(slot => (
                    <th key={slot.id} className="py-3 px-3 text-center">
                      <div className="font-black text-[#101B43]">{slot.id}</div>
                      <div className="text-[10px] text-slate-500 font-semibold normal-case mt-0.5">
                        {slot.timeRange}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {DAYS_OF_WEEK.map(day => {
                  const isCurrentDay = summary.currentDay === day;
                  return (
                    <tr
                      key={day}
                      className={`transition-colors ${
                        isCurrentDay ? 'bg-blue-50/40 font-semibold' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <td className="py-3 px-3.5 font-extrabold text-[#101B43] flex items-center gap-1.5">
                        <span>{day}</span>
                        {isCurrentDay && (
                          <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" title="Today" />
                        )}
                      </td>
                      {GROUP_PERIOD_SLOTS.map(slot => {
                        const cell = summary.matrix[day]?.[slot.id];
                        const isCurrentSlot = isCurrentDay && summary.currentSlot?.id === slot.id;
                        const freeCount = cell ? cell.freeCount : 0;
                        const busyCount = cell ? cell.busyCount : 0;

                        return (
                          <td
                            key={slot.id}
                            className={`py-2 px-3 text-center cursor-pointer transition-all hover:bg-blue-50/70 border-l border-slate-100 ${
                              isCurrentSlot ? 'bg-blue-100/65 ring-2 ring-blue-500/40 font-bold' : ''
                            }`}
                            onClick={() => onSelectCell(day, slot)}
                            title={`Click to inspect members for ${day} ${slot.id} (${slot.timeRange})`}
                          >
                            <div className="flex items-center justify-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black border ${
                                  freeCount > 0
                                    ? 'bg-[#EBF7EE] text-[#16803D] border-emerald-200'
                                    : 'bg-slate-100 text-slate-400 border-slate-200/60'
                                }`}
                                title={`${freeCount} Free`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                <span>{freeCount}</span>
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black border ${
                                  busyCount > 0
                                    ? 'bg-[#FDF2F2] text-[#D92D35] border-rose-200'
                                    : 'bg-slate-100 text-slate-400 border-slate-200/60'
                                }`}
                                title={`${busyCount} Busy / In Class`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                <span>{busyCount}</span>
                              </span>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-medium px-1">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span className="font-bold text-slate-700">Free (Timetable + Active)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <span className="font-bold text-slate-700">Busy / Class</span>
              </div>
            </div>
            <div>
              Highlight indicates current day & active period slot.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
