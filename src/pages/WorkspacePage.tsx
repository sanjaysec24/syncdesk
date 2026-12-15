import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import {
  availabilityService,
  chatService,
  cloudinaryService,
  deskService,
  groupService,
  membershipService
} from '../services';
import {
  computeCurrentLiveAvailability,
  computeSlotAvailability,
  CurrentPeriodInfo,
  getCurrentPeriodInfo,
  MemberAvailabilityRecord,
  TIMETABLE_DAYS,
  TIMETABLE_SLOTS,
  TimetableSlotMeta
} from '../services/availabilityService';
import { ChatMessage, DayOfWeek, GroupTeam, Role, User } from '../types';
import {
  filterGroupsForDesk,
  isGroupApproved,
  isGroupArchivedOrSuspended
} from '../utils/groupGovernance';
import {
  CLOUDINARY_IMAGE_ACCEPT,
  computeChatMessageType,
  createLocalPreviewUrl,
  isSafeImageUrl,
  optimizeCloudinaryImageUrl,
  revokeLocalPreviewUrl,
  validateCloudinaryImageFile
} from '../utils/cloudinaryMedia';
import { buildMemberProfilePath } from '../utils/memberProfile';
import { useUserProfilesMap } from '../hooks/useUserProfilesMap';
import {
  matchesUserDisplayNameQuery,
  resolveNameByUid,
  resolveUserDisplayName
} from '../utils/userDisplayName';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { UserAvatar } from '../components/common/UserAvatar';
import { CoverBanner } from '../components/common/CoverBanner';
import { ImageLightboxModal } from '../components/common/ImageLightboxModal';
import { DeskIconBadge } from '../components/admin/DeskIconBadge';
import { GroupAvatarBadge } from '../components/groups/GroupAvatarBadge';
import {
  Users,
  GraduationCap,
  UserCheck,
  Plus,
  Copy,
  Search,
  ChevronRight,
  ArrowLeft,
  Activity,
  Building2,
  X,
  Clock,
  Layers,
  Lock,
  AlertTriangle,
  RefreshCw,
  ImagePlus,
  Send,
  ShieldAlert
} from 'lucide-react';

interface LiveAvailabilityCardProps {
  variant: 'desktop' | 'mobile';
  activeView: 'all' | 'faculty' | 'students';
  viewRecords: MemberAvailabilityRecord[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  currentPeriodInfo: CurrentPeriodInfo;
  nowMs: number;
  viewerUid: string;
  viewerRecord?: MemberAvailabilityRecord;
  updatingOwnStatus: boolean;
  onToggleOwnStatus: (nextStatus: User['status']) => void;
  onSelectSlot: (day: DayOfWeek, slot: TimetableSlotMeta) => void;
}

const LiveAvailabilityCard: React.FC<LiveAvailabilityCardProps> = ({
  variant,
  activeView,
  viewRecords,
  loading,
  error,
  onRetry,
  currentPeriodInfo,
  nowMs,
  viewerUid,
  viewerRecord,
  updatingOwnStatus,
  onToggleOwnStatus,
  onSelectSlot
}) => {
  const currentLiveSummary = useMemo(
    () => computeCurrentLiveAvailability(viewRecords, currentPeriodInfo, nowMs),
    [viewRecords, currentPeriodInfo, nowMs]
  );

  const slotMatrix = useMemo(() => {
    const matrix: Record<string, ReturnType<typeof computeSlotAvailability>> = {};
    TIMETABLE_DAYS.forEach(day => {
      TIMETABLE_SLOTS.forEach(slot => {
        matrix[`${day}_${slot.id}`] = computeSlotAvailability(
          viewRecords,
          day,
          slot,
          currentPeriodInfo,
          nowMs
        );
      });
    });
    return matrix;
  }, [viewRecords, currentPeriodInfo, nowMs]);

  const hasRecords = viewRecords.length > 0;
  const hasEvaluatedLiveData = !loading && !error && hasRecords && currentLiveSummary.evaluatedCount > 0;
  const isAllUnavailable = !loading && !error && hasRecords && currentLiveSummary.evaluatedCount === 0;
  const viewerLiveStatus: User['status'] = viewerRecord?.user?.status || 'free';
  const isViewerFree = viewerLiveStatus === 'free';

  return (
    <div
      className={`bg-white rounded-[22px] border border-slate-200/80 shadow-2xs ${
        variant === 'mobile' ? 'p-3 min-[375px]:p-4 space-y-3.5' : 'p-5 sm:p-6 space-y-5'
      }`}
    >
      {variant === 'mobile' ? (
        <>
          {/* Mobile Availability Header + Free/Busy Summary Cards */}
          <div className="flex flex-wrap min-[360px]:flex-nowrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#EBF7EE] text-[#16A34A] flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="font-extrabold text-[#101B43] text-sm min-[375px]:text-[15px] leading-tight">
                  Live Availability
                </h3>
                <p className="text-[10.5px] min-[375px]:text-[11px] text-slate-500 font-medium leading-snug mt-0.5">
                  Desk member availability by timetable slots
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="bg-[#EBF7EE] border border-emerald-200/70 rounded-xl px-2.5 py-1.5 min-w-[62px] min-[375px]:min-w-[68px]">
                <div className="text-[9.5px] font-bold text-[#15803D] leading-tight whitespace-nowrap">
                  Free Now
                </div>
                <div className="flex items-center justify-between gap-1.5 mt-0.5">
                  <span className="text-base min-[375px]:text-lg font-black text-[#16803D] leading-none tabular-nums">
                    {loading ? '—' : hasEvaluatedLiveData ? currentLiveSummary.freeCount : '—'}
                  </span>
                  <Users className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                </div>
              </div>

              <div className="bg-[#FDF2F2] border border-rose-200/70 rounded-xl px-2.5 py-1.5 min-w-[62px] min-[375px]:min-w-[68px]">
                <div className="text-[9.5px] font-bold text-[#D92D35] leading-tight whitespace-nowrap">
                  Busy Now
                </div>
                <div className="flex items-center justify-between gap-1.5 mt-0.5">
                  <span className="text-base min-[375px]:text-lg font-black text-[#D92D35] leading-none tabular-nums">
                    {loading ? '—' : hasEvaluatedLiveData ? currentLiveSummary.busyCount : '—'}
                  </span>
                  <Users className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
                </div>
              </div>
            </div>
          </div>

          {/* Mobile My Status & Current Date/Time Compact Row */}
          <div className="flex flex-wrap min-[375px]:flex-nowrap items-center justify-between gap-1.5 min-[375px]:gap-2">
            {viewerRecord?.user ? (
              <div className="inline-flex items-center gap-1 bg-slate-50/90 border border-slate-200/80 rounded-full px-2 py-1 text-[10px] min-[375px]:text-[10.5px] font-bold shrink-0">
                <span className="text-slate-600 pl-0.5 pr-0.5 whitespace-nowrap">My Status:</span>
                <button
                  type="button"
                  disabled={updatingOwnStatus}
                  onClick={() => onToggleOwnStatus('free')}
                  className={`px-2 py-0.5 rounded-full transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                    isViewerFree
                      ? 'bg-[#16A34A] text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200/90 hover:bg-slate-100'
                  }`}
                >
                  Free
                </button>
                <button
                  type="button"
                  disabled={updatingOwnStatus}
                  onClick={() => onToggleOwnStatus('busy')}
                  className={`px-2 py-0.5 rounded-full transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                    !isViewerFree
                      ? 'bg-[#DC2626] text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200/90 hover:bg-slate-100'
                  }`}
                >
                  Busy
                </button>
              </div>
            ) : (
              <div />
            )}

            {viewerRecord?.user && (
              <div className="hidden min-[375px]:block w-px h-5 bg-slate-200 shrink-0" aria-hidden="true" />
            )}

            <div className="inline-flex items-center gap-1 px-2 min-[390px]:px-2.5 py-1 rounded-full bg-slate-50/90 border border-slate-200/80 text-slate-700 text-[9.5px] min-[412px]:text-[10.5px] font-semibold min-w-0 max-w-full">
              <Clock className="w-3 h-3 min-[390px]:w-3.5 min-[390px]:h-3.5 text-[#2563EB] shrink-0" />
              <span className="truncate whitespace-nowrap">{currentPeriodInfo.formattedDateTime}</span>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Desktop Header Row (Untouched) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                <Activity className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-sm">LIVE AVAILABILITY</h3>
                <p className="text-xs text-slate-500 font-semibold">
                  {activeView.toUpperCase()} View • {viewRecords.length}{' '}
                  {viewRecords.length === 1 ? 'Member' : 'Members'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {viewerRecord?.user && (
                <div className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl p-1 text-[11px] font-bold">
                  <span className="text-slate-500 px-1.5">My Status:</span>
                  <button
                    type="button"
                    disabled={updatingOwnStatus}
                    onClick={() => onToggleOwnStatus('free')}
                    className={`px-2 py-0.5 rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${
                      isViewerFree
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    Free
                  </button>
                  <button
                    type="button"
                    disabled={updatingOwnStatus}
                    onClick={() => onToggleOwnStatus('busy')}
                    className={`px-2 py-0.5 rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${
                      !isViewerFree
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    Busy
                  </button>
                </div>
              )}

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs font-bold">
                <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>{currentPeriodInfo.formattedDateTime}</span>
              </div>
            </div>
          </div>

          {/* Desktop Live Summary Strip (Untouched) */}
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
            <div className="bg-[#EBF7EE] rounded-2xl p-4 border border-emerald-200/60 flex items-center justify-between">
              <div>
                <span className="text-xs font-extrabold text-emerald-800 uppercase tracking-wider">
                  Free Now
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-[#16803D] mt-0.5 tabular-nums">
                  {loading ? '—' : hasEvaluatedLiveData ? currentLiveSummary.freeCount : '—'}
                </h2>
              </div>
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-white/80 text-[#16803D] flex items-center justify-center shadow-xs shrink-0">
                <Users className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
            </div>

            <div className="bg-[#FDF2F2] rounded-2xl p-4 border border-rose-200/60 flex items-center justify-between">
              <div>
                <span className="text-xs font-extrabold text-rose-800 uppercase tracking-wider">
                  Busy Now
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-[#D92D35] mt-0.5 tabular-nums">
                  {loading ? '—' : hasEvaluatedLiveData ? currentLiveSummary.busyCount : '—'}
                </h2>
              </div>
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-white/80 text-[#D92D35] flex items-center justify-center shadow-xs shrink-0">
                <Users className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
            </div>

            <div
              className={`rounded-2xl p-4 border flex items-center justify-between ${
                currentPeriodInfo.currentSlot
                  ? 'bg-[#FEF9EC] border-amber-200/80'
                  : 'bg-slate-50 border-slate-200/80'
              }`}
            >
              <div>
                <span
                  className={`text-xs font-extrabold uppercase tracking-wider ${
                    currentPeriodInfo.currentSlot ? 'text-amber-800' : 'text-slate-500'
                  }`}
                >
                  Current Period
                </span>
                {currentPeriodInfo.currentSlot ? (
                  <>
                    <h4 className="text-sm font-black text-amber-900 mt-1">
                      {currentPeriodInfo.currentSlot.id} • {currentPeriodInfo.currentSlot.timeRange}
                    </h4>
                    <p className="text-[11px] font-semibold text-amber-700 mt-0.5">
                      {currentPeriodInfo.currentDay} • Active Now
                    </p>
                  </>
                ) : (
                  <>
                    <h4 className="text-sm font-black text-slate-800 mt-1">
                      {currentPeriodInfo.noActiveMessage}
                    </h4>
                    <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                      Outside scheduled timetable hours
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Availability States (Loading / Error / Empty / Unavailable / 6x4 Grid) */}
      {loading ? (
        <div className="space-y-2.5 pt-1" aria-busy="true">
          <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
          {[0, 1, 2, 3].map(idx => (
            <div key={idx} className="h-14 rounded-xl bg-slate-100/80 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold">Availability Data Unavailable</div>
              <p className="text-rose-700 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-3.5 py-2 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : !hasRecords ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <h4 className="text-sm font-extrabold text-[#14264B]">
            No members in this view
          </h4>
          <p className="text-xs text-slate-500">
            Live availability slots will populate automatically once members match this view.
          </p>
        </div>
      ) : isAllUnavailable ? (
        <div className="p-6 rounded-2xl bg-amber-50/70 border border-amber-200 text-center space-y-2">
          <AlertTriangle className="w-7 h-7 text-amber-600 mx-auto" />
          <h4 className="text-sm font-extrabold text-amber-950">
            Availability data is currently unavailable
          </h4>
          <p className="text-xs text-amber-800">
            Member schedule or profile records could not be retrieved right now.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-1 px-4 py-2 rounded-xl bg-white border border-amber-200 text-xs font-bold text-amber-900 hover:bg-amber-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload Availability</span>
          </button>
        </div>
      ) : variant === 'mobile' ? (
        <div className="space-y-1.5">
          {currentLiveSummary.unavailableCount > 0 && (
            <div className="flex items-center justify-end text-[10.5px] font-bold text-amber-700 px-0.5">
              <span>{currentLiveSummary.unavailableCount} member(s) unavailable</span>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/80 overflow-hidden bg-white">
            <table className="w-full table-fixed border-collapse text-center">
              <colgroup>
                <col className="w-[26%] min-[375px]:w-[25%]" />
                <col />
                <col />
                <col />
                <col />
              </colgroup>
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80">
                  <th className="py-2.5 px-2 min-[375px]:px-2.5 text-left font-bold text-[10px] min-[375px]:text-[11px] text-[#14264B] border-r border-slate-200/70 align-middle">
                    Day
                  </th>
                  {TIMETABLE_SLOTS.map(slot => {
                    const isActiveSlot = currentPeriodInfo.currentSlot?.id === slot.id;
                    const [startTime, endTime] = slot.timeRange.split(/\s*–\s*/);
                    return (
                      <th
                        key={slot.id}
                        className={`py-2 px-0.5 min-[375px]:px-1 border-r last:border-r-0 border-slate-200/70 align-middle ${
                          isActiveSlot ? 'bg-amber-50/70' : ''
                        }`}
                      >
                        <div className="font-bold text-[8.5px] min-[360px]:text-[9.5px] min-[390px]:text-[10px] leading-[1.25] text-[#14264B]">
                          <span className="block whitespace-nowrap">{startTime} –</span>
                          <span className="block whitespace-nowrap">{endTime}</span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {TIMETABLE_DAYS.map(day => {
                  const isToday = currentPeriodInfo.currentDay === day;

                  return (
                    <tr key={day} className={isToday ? 'bg-[#EFF5FF]/55' : 'bg-white'}>
                      <td
                        className={`py-2 px-1.5 min-[375px]:px-2 text-left border-r border-slate-200/70 align-middle ${
                          isToday
                            ? 'bg-[#E8F0FE] text-[#14264B] border-l-[3.5px] border-l-[#2563EB]'
                            : 'bg-white text-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1 min-w-0">
                          <span className="font-bold text-[10px] min-[360px]:text-[10.5px] min-[390px]:text-[11px] leading-tight">
                            {day}
                          </span>
                          {isToday && (
                            <span className="px-1.5 py-[1px] rounded-full bg-[#1D63ED] text-white text-[7.5px] min-[390px]:text-[8px] font-extrabold uppercase tracking-wide leading-tight shrink-0">
                              TODAY
                            </span>
                          )}
                        </div>
                      </td>

                      {TIMETABLE_SLOTS.map(slot => {
                        const summary = slotMatrix[`${day}_${slot.id}`];
                        const isCurrentCell =
                          isToday && currentPeriodInfo.currentSlot?.id === slot.id;
                        const cellUnavailable = !summary || summary.evaluatedCount === 0;

                        return (
                          <td
                            key={slot.id}
                            className={`p-0.5 min-[360px]:p-1 border-r last:border-r-0 border-slate-200/70 align-middle ${
                              isCurrentCell ? 'bg-amber-50/70' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onSelectSlot(day, slot)}
                              aria-label={`${day} ${slot.timeRange}: ${
                                cellUnavailable
                                  ? 'Unavailable'
                                  : `${summary.freeCount} free, ${summary.busyCount} busy`
                              }`}
                              className={`w-full min-h-[42px] py-1 px-0.5 rounded-lg flex flex-col justify-center gap-1 transition-colors cursor-pointer active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                                isCurrentCell
                                  ? 'ring-1 ring-inset ring-amber-300/80 hover:bg-amber-100/50'
                                  : 'hover:bg-blue-50/50'
                              }`}
                            >
                              {cellUnavailable ? (
                                <span className="text-[9.5px] font-semibold text-slate-400 text-center block">
                                  —
                                </span>
                              ) : (
                                <>
                                  <div className="w-full flex items-center justify-between gap-1 px-1.5 min-[375px]:px-2 py-[2.5px] rounded-full bg-[#E5F6EC] text-[#16845B] text-[10px] min-[375px]:text-[11px] font-bold tabular-nums leading-tight whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#16845B] shrink-0" />
                                      <span>F</span>
                                    </span>
                                    <span className="font-extrabold">{summary.freeCount}</span>
                                  </div>
                                  <div className="w-full flex items-center justify-between gap-1 px-1.5 min-[375px]:px-2 py-[2.5px] rounded-full bg-[#FCE8EB] text-[#D64555] text-[10px] min-[375px]:text-[11px] font-bold tabular-nums leading-tight whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#D64555] shrink-0" />
                                      <span>B</span>
                                    </span>
                                    <span className="font-extrabold">{summary.busyCount}</span>
                                  </div>
                                </>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 px-0.5">
            <span>Tap any slot to inspect Free &amp; Busy members</span>
            {currentLiveSummary.unavailableCount > 0 && (
              <span className="text-amber-700 font-bold">
                {currentLiveSummary.unavailableCount} member(s) unavailable
              </span>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/80 overflow-hidden bg-white">
            <table className="w-full table-fixed text-center border-collapse text-xs">
              <colgroup>
                <col className="w-[24%]" />
                <col />
                <col />
                <col />
                <col />
              </colgroup>
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200/80 text-slate-600">
                  <th className="py-3 px-2.5 xl:px-3 text-left font-extrabold uppercase tracking-wider text-[11px] bg-slate-50 border-r border-slate-200/70 align-middle">
                    Day
                  </th>
                  {TIMETABLE_SLOTS.map(slot => {
                    const isActiveSlot = currentPeriodInfo.currentSlot?.id === slot.id;
                    const [startTime, endTime] = slot.timeRange.split(/\s*–\s*/);
                    return (
                      <th
                        key={slot.id}
                        className={`py-2.5 px-1.5 border-r last:border-r-0 border-slate-200/60 align-middle transition-colors ${
                          isActiveSlot ? 'bg-amber-50/90 text-amber-950' : ''
                        }`}
                      >
                        <div className="flex flex-col items-center justify-center leading-tight font-extrabold text-[10.5px] xl:text-[11px]">
                          <span className="whitespace-nowrap">{startTime} –</span>
                          <span className="whitespace-nowrap">{endTime}</span>
                          {isActiveSlot && (
                            <span className="mt-1 px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[8.5px] font-extrabold uppercase leading-none">
                              Live
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {TIMETABLE_DAYS.map(day => {
                  const isToday = currentPeriodInfo.currentDay === day;

                  return (
                    <tr
                      key={day}
                      className={`transition-colors ${
                        isToday ? 'bg-blue-50/25' : 'hover:bg-slate-50/50'
                      }`}
                    >
                      <td
                        className={`py-2.5 px-2 xl:px-2.5 text-left font-extrabold border-r border-slate-200/70 align-middle ${
                          isToday
                            ? 'bg-blue-50/90 text-[#14264B] border-l-4 border-l-[#2563EB]'
                            : 'bg-white text-slate-900'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1 min-w-0">
                          <span className="text-[11px] xl:text-xs leading-tight">{day}</span>
                          {isToday && (
                            <span className="px-1.5 py-0.5 rounded-md bg-[#2563EB] text-white text-[8.5px] font-bold uppercase leading-none shrink-0">
                              Today
                            </span>
                          )}
                        </div>
                      </td>

                      {TIMETABLE_SLOTS.map(slot => {
                        const summary = slotMatrix[`${day}_${slot.id}`];
                        const isCurrentCell =
                          isToday && currentPeriodInfo.currentSlot?.id === slot.id;
                        const cellUnavailable = !summary || summary.evaluatedCount === 0;

                        return (
                          <td
                            key={slot.id}
                            className={`p-1 xl:p-1.5 border-r last:border-r-0 border-slate-100 align-middle ${
                              isCurrentCell ? 'bg-amber-50/50' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onSelectSlot(day, slot)}
                              className={`w-full p-1.5 xl:p-2 rounded-xl border transition-all cursor-pointer flex flex-col items-stretch gap-1 ${
                                isCurrentCell
                                  ? 'bg-amber-50/90 border-amber-400 ring-2 ring-amber-300/60 hover:border-amber-500'
                                  : 'bg-slate-50/60 border-slate-200/80 hover:bg-blue-50/60 hover:border-blue-300'
                              }`}
                            >
                              {cellUnavailable ? (
                                <span className="text-[10px] xl:text-[11px] font-semibold text-slate-500 py-1.5">
                                  Unavailable
                                </span>
                              ) : (
                                <>
                                  <div className="flex items-center justify-between gap-1 px-1.5 xl:px-2 py-0.5 rounded-lg bg-[#EBF7EE] border border-emerald-200/70 text-[#16803D] text-[10px] xl:text-[11px] font-bold tabular-nums whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#16803D] shrink-0" />
                                      <span>Free</span>
                                    </span>
                                    <span>{summary.freeCount}</span>
                                  </div>
                                  <div className="flex items-center justify-between gap-1 px-1.5 xl:px-2 py-0.5 rounded-lg bg-[#FDF2F2] border border-rose-200/70 text-[#D92D35] text-[10px] xl:text-[11px] font-bold tabular-nums whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#D92D35] shrink-0" />
                                      <span>Busy</span>
                                    </span>
                                    <span>{summary.busyCount}</span>
                                  </div>
                                </>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export const WorkspacePage: React.FC = () => {
  const { deskId } = useParams<{ deskId: string }>();
  const { currentUser, verifiedAdminTier, updateUserProfile } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const activeUid = auth.currentUser?.uid || currentUser.id;
  const isAdmin = currentUser.role === 'admin' && Boolean(verifiedAdminTier);

  const [officialDesk, setOfficialDesk] = useState<GroupTeam | null>(null);
  const [deskLoaded, setDeskLoaded] = useState(!deskId);
  const [fallbackOfficialDesks, setFallbackOfficialDesks] = useState<GroupTeam[]>([]);
  const [activeMembershipDeskIds, setActiveMembershipDeskIds] = useState<string[]>([]);
  const [membershipLoaded, setMembershipLoaded] = useState(!deskId);
  const [memberCountsByDeskId, setMemberCountsByDeskId] = useState<Record<string, number>>({});
  const [deskGroupsList, setDeskGroupsList] = useState<GroupTeam[]>([]);
  const [workspaceError, setWorkspaceError] = useState('');

  // Real-time desk members & availability state
  const [deskMembershipEntries, setDeskMembershipEntries] = useState<
    Array<{ uid: string; role: Role }>
  >([]);
  const [membersLoaded, setMembersLoaded] = useState(false);
  const [membersError, setMembersError] = useState('');
  const [availabilityRecords, setAvailabilityRecords] = useState<MemberAvailabilityRecord[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [updatingOwnStatus, setUpdatingOwnStatus] = useState(false);

  // Live current clock (updated every 30s so active slot stays accurate)
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const currentPeriodInfo = useMemo(() => getCurrentPeriodInfo(now), [now]);

  // Subscribe to desk metadata & viewer memberships
  useEffect(() => {
    if (!deskId) {
      setDeskLoaded(true);
      setMembershipLoaded(true);

      const unsubOfficial = deskService.subscribeToOfficialDesks(desks => {
        setFallbackOfficialDesks(desks);
      });
      const unsubUserMemberships = membershipService.subscribeToUserDeskMemberships(
        activeUid,
        state => {
          setActiveMembershipDeskIds(state.activeDeskIds);
        }
      );
      const unsubCounts = membershipService.subscribeToDeskMemberCounts(counts => {
        setMemberCountsByDeskId(counts);
      });
      return () => {
        unsubOfficial();
        unsubUserMemberships();
        unsubCounts();
      };
    }

    setDeskLoaded(false);
    setMembershipLoaded(false);
    setWorkspaceError('');

    const unsubDesk = deskService.subscribeToDeskById(
      deskId,
      desk => {
        setOfficialDesk(desk);
        setDeskLoaded(true);
      },
      err => {
        setWorkspaceError(err.message || 'Unable to verify desk workspace.');
        setDeskLoaded(true);
      }
    );

    const unsubMemberships = membershipService.subscribeToUserDeskMemberships(
      activeUid,
      state => {
        setActiveMembershipDeskIds(state.activeDeskIds);
        setMembershipLoaded(true);
      },
      err => {
        setWorkspaceError(err.message || 'Unable to verify desk membership.');
        setMembershipLoaded(true);
      }
    );

    const unsubCounts = membershipService.subscribeToDeskMemberCounts(counts => {
      setMemberCountsByDeskId(counts);
    });

    return () => {
      unsubDesk();
      unsubMemberships();
      unsubCounts();
    };
  }, [deskId, activeUid]);

  const currentDesk = useMemo(() => {
    if (deskId) return officialDesk;
    if (fallbackOfficialDesks.length > 0) {
      const firstJoined = fallbackOfficialDesks.find(d => activeMembershipDeskIds.includes(d.id));
      return firstJoined || fallbackOfficialDesks[0];
    }
    return null;
  }, [deskId, officialDesk, fallbackOfficialDesks, activeMembershipDeskIds]);

  const effectiveDeskId = deskId || currentDesk?.id || '';

  // Subscribe to real-time desk members list for effectiveDeskId
  useEffect(() => {
    if (!effectiveDeskId) {
      setDeskMembershipEntries([]);
      setMembersLoaded(true);
      return;
    }

    setMembersLoaded(false);
    setMembersError('');

    const unsubMembers = membershipService.subscribeToDeskMembers(
      effectiveDeskId,
      entries => {
        setDeskMembershipEntries(entries);
        setMembersLoaded(true);
      },
      err => {
        setMembersError(err.message || 'Unable to load desk members.');
        setMembersLoaded(true);
      }
    );

    return () => unsubMembers();
  }, [effectiveDeskId, retryNonce]);

  // Combine deskMembers entries with any legacy leaderId/members fields on the desk document
  const mergedMemberEntries = useMemo(() => {
    const map = new Map<string, Role>();
    deskMembershipEntries.forEach(entry => {
      map.set(entry.uid, entry.role);
    });
    if (currentDesk?.leaderId && !map.has(currentDesk.leaderId)) {
      map.set(currentDesk.leaderId, 'faculty');
    }
    if (Array.isArray(currentDesk?.members)) {
      currentDesk.members.forEach(uid => {
        if (uid && !map.has(uid)) {
          map.set(uid, 'student');
        }
      });
    }
    return Array.from(map.entries()).map(([uid, role]) => ({ uid, role }));
  }, [deskMembershipEntries, currentDesk?.leaderId, currentDesk?.members]);

  const memberEntriesKey = useMemo(
    () => mergedMemberEntries.map(e => `${e.uid}:${e.role}`).sort().join('|'),
    [mergedMemberEntries]
  );

  // Subscribe to real-time Firestore availability (users, timetables, and permitted presence)
  useEffect(() => {
    if (!membersLoaded) {
      setAvailabilityLoading(true);
      return;
    }

    if (mergedMemberEntries.length === 0) {
      setAvailabilityRecords([]);
      setAvailabilityLoading(false);
      setAvailabilityError('');
      return;
    }

    setAvailabilityLoading(true);
    setAvailabilityError('');

    const unsubAvailability = availabilityService.subscribeToDeskMembersAvailability(
      mergedMemberEntries,
      {
        viewerUid: activeUid,
        canReadAllPresence: isAdmin
      },
      ({ records, loading, error }) => {
        setAvailabilityRecords(records);
        setAvailabilityLoading(loading);
        setAvailabilityError(error);
      }
    );

    return () => unsubAvailability();
  }, [membersLoaded, memberEntriesKey, activeUid, isAdmin, retryNonce]);

  const [activeView, setActiveView] = useState<'all' | 'faculty' | 'students'>('all');
  const [rightTab, setRightTab] = useState<'members' | 'chat' | 'settings'>('members');
  const [memberSearch, setMemberSearch] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [deskChatMessages, setDeskChatMessages] = useState<ChatMessage[]>([]);
  const [deskChatLoading, setDeskChatLoading] = useState(true);
  const [deskChatError, setDeskChatError] = useState('');
  const [pendingChatAttachment, setPendingChatAttachment] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [uploadingChatImage, setUploadingChatImage] = useState(false);
  const [chatUploadProgress, setChatUploadProgress] = useState<number | null>(null);
  const [sendingChat, setSendingChat] = useState(false);
  const [chatSendError, setChatSendError] = useState('');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [brokenChatImageIds, setBrokenChatImageIds] = useState<Record<string, boolean>>({});
  const chatFileInputRef = useRef<HTMLInputElement | null>(null);
  const chatPreviewUrlRef = useRef<string | null>(null);
  const [copied, setCopied] = useState(false);

  const isMessagingRestricted = Boolean(
    currentUser.restrictions?.messagingRestricted ||
      currentUser.accountStatus === 'deactivated' ||
      currentUser.isDisabled
  );

  // Mobile member filter state
  const [mobileMemberSearch, setMobileMemberSearch] = useState('');
  const [mobileMemberRole, setMobileMemberRole] = useState<'all' | 'student' | 'faculty'>('all');

  // Interactive Availability Drawer State
  const [selectedSlot, setSelectedSlot] = useState<{ day: DayOfWeek; slot: TimetableSlotMeta } | null>(
    null
  );
  const [drawerSearch, setDrawerSearch] = useState('');
  const [drawerRoleFilter, setDrawerRoleFilter] = useState<'all' | 'faculty' | 'students'>('all');
  const [drawerStatusFilter, setDrawerStatusFilter] = useState<'all' | 'free' | 'busy'>('all');

  // Derived real member lists
  const viewRecords = useMemo(() => {
    return availabilityRecords.filter(rec => {
      const role = rec.user?.role || rec.fallbackRole;
      if (activeView === 'faculty') return role === 'faculty';
      if (activeView === 'students') return role === 'student';
      return true;
    });
  }, [availabilityRecords, activeView]);

  const realMemberProfiles = useMemo(() => {
    return availabilityRecords
      .filter(rec => Boolean(rec.user))
      .map(rec => rec.user as User);
  }, [availabilityRecords]);

  const categoryProfiles = useMemo(() => {
    return viewRecords
      .filter(rec => Boolean(rec.user))
      .map(rec => rec.user as User);
  }, [viewRecords]);

  const filteredUsers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return categoryProfiles.filter(
      u =>
        matchesUserDisplayNameQuery(u, q) ||
        (u.department || '').toLowerCase().includes(q)
    );
  }, [categoryProfiles, memberSearch]);

  const mobileFilteredUsers = useMemo(() => {
    const q = mobileMemberSearch.trim().toLowerCase();
    return realMemberProfiles.filter(u => {
      const matchesSearch =
        matchesUserDisplayNameQuery(u, q) ||
        (u.department || '').toLowerCase().includes(q);
      const matchesRole = mobileMemberRole === 'all' || u.role === mobileMemberRole;
      return matchesSearch && matchesRole;
    });
  }, [realMemberProfiles, mobileMemberSearch, mobileMemberRole]);

  const facultyCount = useMemo(
    () => availabilityRecords.filter(r => (r.user?.role || r.fallbackRole) === 'faculty').length,
    [availabilityRecords]
  );
  const studentCount = useMemo(
    () => availabilityRecords.filter(r => (r.user?.role || r.fallbackRole) === 'student').length,
    [availabilityRecords]
  );
  const allDeskMembersCount =
    mergedMemberEntries.length > 0
      ? mergedMemberEntries.length
      : currentDesk
      ? memberCountsByDeskId[currentDesk.id] ?? currentDesk.membersCount ?? 0
      : 0;
  const totalMembers =
    activeView === 'faculty'
      ? facultyCount
      : activeView === 'students'
      ? studentCount
      : allDeskMembersCount;

  const hasDeskAccess =
    !deskId ||
    isAdmin ||
    Boolean(
      currentDesk &&
        (activeMembershipDeskIds.includes(currentDesk.id) ||
          currentDesk.leaderId === activeUid ||
          (Array.isArray(currentDesk.members) && currentDesk.members.includes(activeUid)))
    );

  useEffect(() => {
    if (!effectiveDeskId || !hasDeskAccess || !deskLoaded || !membershipLoaded) {
      setDeskGroupsList([]);
      return;
    }

    const unsubDeskGroups = groupService.subscribeToDeskGroups(
      effectiveDeskId,
      list => {
        setDeskGroupsList(list);
      },
      () => {
        setDeskGroupsList([]);
      },
      {
        isAdmin,
        viewerUid: activeUid
      }
    );

    return () => unsubDeskGroups();
  }, [effectiveDeskId, hasDeskAccess, deskLoaded, membershipLoaded, isAdmin, activeUid]);

  const deskScopedGroups = useMemo(() => {
    if (!effectiveDeskId) return [];
    return filterGroupsForDesk(deskGroupsList, effectiveDeskId, activeUid, {
      includeRejectedForCreator: true,
      isAdmin
    });
  }, [deskGroupsList, effectiveDeskId, activeUid, isAdmin]);

  const sidebarPrimaryGroups = useMemo(
    () =>
      deskScopedGroups.filter(
        g => g.category !== 'Capstone Project' && g.category !== 'AICTE Idea Lab'
      ),
    [deskScopedGroups]
  );

  const sidebarTeamGroups = useMemo(
    () =>
      deskScopedGroups.filter(
        g => g.category === 'Capstone Project' || g.category === 'AICTE Idea Lab'
      ),
    [deskScopedGroups]
  );

  useEffect(() => {
    const channelId = effectiveDeskId || 'general';
    if (deskId && (!deskLoaded || !membershipLoaded || !hasDeskAccess)) {
      setDeskChatMessages([]);
      setDeskChatLoading(false);
      return;
    }

    setDeskChatLoading(true);
    setDeskChatError('');
    const unsubChat = chatService.subscribeToMessages(
      channelId,
      list => {
        setDeskChatMessages(list);
        setDeskChatLoading(false);
      },
      err => {
        setDeskChatError(err?.message || 'Unable to load desk chat messages.');
        setDeskChatLoading(false);
      }
    );

    return () => unsubChat();
  }, [deskId, effectiveDeskId, deskLoaded, membershipLoaded, hasDeskAccess]);

  const deskChatUids = useMemo(
    () => deskChatMessages.map(m => m.senderId),
    [deskChatMessages]
  );
  const deskProfilesMap = useUserProfilesMap(deskChatUids, realMemberProfiles);

  useEffect(() => {
    return () => {
      if (chatPreviewUrlRef.current) {
        revokeLocalPreviewUrl(chatPreviewUrlRef.current);
        chatPreviewUrlRef.current = null;
      }
    };
  }, []);

  const clearPendingChatAttachment = () => {
    if (chatPreviewUrlRef.current) {
      revokeLocalPreviewUrl(chatPreviewUrlRef.current);
      chatPreviewUrlRef.current = null;
    }
    setPendingChatAttachment(null);
  };

  const handleChatImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadingChatImage || sendingChat) return;

    const validationError = validateCloudinaryImageFile(file);
    if (validationError) {
      setChatSendError(validationError);
      return;
    }

    setChatSendError('');
    if (chatPreviewUrlRef.current) {
      revokeLocalPreviewUrl(chatPreviewUrlRef.current);
    }
    const previewUrl = createLocalPreviewUrl(file);
    chatPreviewUrlRef.current = previewUrl;
    setPendingChatAttachment({ file, previewUrl });
  };

  const handleToggleOwnStatus = async (nextStatus: User['status']) => {
    if (!activeUid || updatingOwnStatus) return;
    setUpdatingOwnStatus(true);
    try {
      await updateUserProfile({ status: nextStatus }, { preserveProfileCompleted: true });
    } finally {
      setUpdatingOwnStatus(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingChat || uploadingChatImage || isMessagingRestricted) return;
    if (!chatInput.trim() && !pendingChatAttachment) return;

    const channelId = effectiveDeskId || 'general';
    setChatSendError('');
    setSendingChat(true);
    let imageUrl = '';
    let imagePublicId = '';

    try {
      if (pendingChatAttachment) {
        setUploadingChatImage(true);
        setChatUploadProgress(0);
        const result = await cloudinaryService.uploadImage(pendingChatAttachment.file, {
          folder: `desks/${channelId}/chat`,
          fileName: pendingChatAttachment.file.name,
          onProgress: pct => setChatUploadProgress(pct)
        });
        imageUrl = result.secureUrl;
        imagePublicId = result.publicId;
        setUploadingChatImage(false);
        setChatUploadProgress(null);
      }

      await chatService.sendMessage({
        senderId: activeUid,
        senderName: resolveUserDisplayName(currentUser, 'User'),
        senderAvatar: currentUser.avatar || '',
        senderRole: currentUser.role || 'student',
        content: chatInput.trim(),
        channelId,
        ...(effectiveDeskId ? { deskId: effectiveDeskId } : {}),
        channelType: effectiveDeskId ? 'desk' : 'campus',
        ...(imageUrl ? { imageUrl, imagePublicId } : {}),
        messageType: computeChatMessageType(chatInput, imageUrl)
      });

      setChatInput('');
      clearPendingChatAttachment();
    } catch (err: any) {
      setChatSendError(err?.message || 'Unable to send message.');
    } finally {
      setUploadingChatImage(false);
      setChatUploadProgress(null);
      setSendingChat(false);
    }
  };

  const handleBackNavigation = () => {
    if (isAdmin) {
      navigate('/admin/dashboard');
    } else if (currentUser.role === 'faculty') {
      navigate('/faculty');
    } else {
      navigate('/student/dashboard');
    }
  };

  if (deskId && (!deskLoaded || !membershipLoaded)) {
    return (
      <div className="min-h-screen bg-[#F6F5FB] flex items-center justify-center p-4 font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 max-w-sm w-full">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-bold text-slate-700">Verifying workspace access...</p>
        </div>
      </div>
    );
  }

  if (deskId && (!currentDesk || !hasDeskAccess || workspaceError)) {
    return (
      <div className="min-h-screen bg-[#F6F5FB] flex items-center justify-center p-4 font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8 text-center space-y-4 max-w-md w-full">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            {!currentDesk ? <AlertTriangle className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <h2 className="text-xl font-black text-[#14264B]">
            {workspaceError
              ? 'Unable to Load Workspace'
              : !currentDesk
              ? 'Workspace Not Found or Inactive'
              : 'Active Membership Required'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {workspaceError
              ? workspaceError
              : !currentDesk
              ? 'This official desk does not exist or is no longer active.'
              : 'You must be an active member of this desk before opening its workspace.'}
          </p>
          <button
            type="button"
            onClick={handleBackNavigation}
            className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {isAdmin ? 'Admin Portal' : currentUser.role === 'faculty' ? 'Command Center' : 'My Desks'}</span>
          </button>
        </div>
      </div>
    );
  }

  // Real-time drawer slot inspection
  const selectedSlotSummary = selectedSlot
    ? computeSlotAvailability(
        viewRecords,
        selectedSlot.day,
        selectedSlot.slot,
        currentPeriodInfo,
        now.getTime()
      )
    : null;

  const slotMembers = selectedSlotSummary ? selectedSlotSummary.members : [];
  const slotFreeCount = selectedSlotSummary ? selectedSlotSummary.freeCount : 0;
  const slotBusyCount = selectedSlotSummary ? selectedSlotSummary.busyCount : 0;

  const filteredDrawerMembers = slotMembers.filter(m => {
    const q = drawerSearch.trim().toLowerCase();
    const resolvedMemberName = resolveNameByUid(m.uid, deskProfilesMap, m.name, 'User');
    const matchesSearch =
      !q ||
      resolvedMemberName.toLowerCase().includes(q) ||
      m.department.toLowerCase().includes(q);
    const matchesRole =
      drawerRoleFilter === 'all' ||
      (drawerRoleFilter === 'faculty' && m.role === 'faculty') ||
      (drawerRoleFilter === 'students' && m.role === 'student');
    const matchesStatus = drawerStatusFilter === 'all' || m.slotStatus === drawerStatusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const viewerRecord = availabilityRecords.find(r => r.uid === activeUid);
  const combinedAvailabilityLoading = !membersLoaded || availabilityLoading;
  const combinedAvailabilityError = membersError || availabilityError;

  return (
    <div className="min-h-screen bg-[#F6F7FB] font-['Plus_Jakarta_Sans',sans-serif] text-slate-800 pb-24 lg:pb-12 relative overflow-x-hidden">
      <Header />

      {/* =========================================
          MAIN CONTAINER
         ========================================= */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5 w-full">
        <BackButton
          fallbackPath={isAdmin ? '/admin/dashboard' : currentUser.role === 'faculty' ? '/faculty' : '/student/dashboard'}
          onBeforeNavigate={() => {
            if (selectedSlot) {
              setSelectedSlot(null);
              return true;
            }
          }}
        />

        <input
          ref={chatFileInputRef}
          type="file"
          accept={CLOUDINARY_IMAGE_ACCEPT}
          onChange={handleChatImagePick}
          className="hidden"
        />

        {/* =========================================
            2. DESK TITLE SECTION
           ========================================= */}
        <div className="space-y-4">
          {currentDesk?.coverImage && isSafeImageUrl(currentDesk.coverImage) && (
            <CoverBanner
              src={currentDesk.coverImage}
              alt={`${currentDesk.name} banner`}
              heightClass="h-28 sm:h-36"
              priority
              className="rounded-2xl border border-slate-200/80 shadow-2xs"
            />
          )}

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <DeskIconBadge
                name={currentDesk?.name || 'IDEA Lab Desk'}
                avatar={currentDesk?.avatar}
                iconKey={currentDesk?.iconKey}
                sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                iconClass="w-6 h-6"
              />
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] font-extrabold text-blue-600 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" /> DESK WORKSPACE
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-[#101B43] tracking-tight truncate">
                  {currentDesk?.name || 'IDEA Lab Desk'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  {currentDesk?.description || 'AICTE IDEA Lab Workspace'} • {totalMembers} Members
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                onClick={handleCopyLink}
                className="px-4 py-2 sm:py-2.5 rounded-full sm:rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs sm:text-sm shadow-2xs transition-all flex items-center gap-2 cursor-pointer"
              >
                <Copy className="w-4 h-4 text-blue-600" />
                <span>{copied ? 'Copied Link!' : 'Copy invite link'}</span>
              </button>

              {hasDeskAccess && effectiveDeskId && (
                <button
                  type="button"
                  onClick={() => navigate(`/desks/${effectiveDeskId}/groups?create=1`)}
                  className="px-5 py-2.5 rounded-2xl bg-[#2166E8] hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-blue-500/20 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create group</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* =========================================================================
            3. DESKTOP THREE-COLUMN GRID LAYOUT (Hidden on mobile/tablet < 1024px)
           ======================================================================== */}
        <div className="hidden lg:grid gap-4 items-start w-full lg:grid-cols-[minmax(190px,0.55fr)_minmax(0,1.55fr)_minmax(260px,1fr)] xl:grid-cols-[minmax(240px,0.58fr)_minmax(0,1.5fr)_minmax(340px,1fr)]">
          {/* LEFT COLUMN — VIEWS & ORGANIZATION */}
          <div className="bg-white rounded-[22px] p-5 border border-slate-200/80 shadow-2xs space-y-6">
            <div className="space-y-2">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider px-3">VIEWS</span>
              <div className="space-y-1">
                <button
                  onClick={() => setActiveView('all')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    activeView === 'all' ? 'bg-[#EBF2FF] text-[#2166E8]' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4" />
                    <span>All Members</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] ${activeView === 'all' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'}`}>
                    {allDeskMembersCount}
                  </span>
                </button>

                <button
                  onClick={() => setActiveView('faculty')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    activeView === 'faculty' ? 'bg-[#EBF2FF] text-[#2166E8]' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <UserCheck className="w-4 h-4" />
                    <span>Faculty</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] ${activeView === 'faculty' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'}`}>
                    {facultyCount}
                  </span>
                </button>

                <button
                  onClick={() => setActiveView('students')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    activeView === 'students' ? 'bg-[#EBF2FF] text-[#2166E8]' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <GraduationCap className="w-4 h-4" />
                    <span>Students</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] ${activeView === 'students' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'}`}>
                    {studentCount}
                  </span>
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between px-3">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">GROUPS</span>
                <span className="text-[10px] font-bold text-slate-400">{sidebarPrimaryGroups.length}</span>
              </div>
              <div className="space-y-1">
                {hasDeskAccess && effectiveDeskId && (
                  <button
                    type="button"
                    onClick={() => navigate(`/desks/${effectiveDeskId}/groups?create=1`)}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-2xl text-xs font-bold text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New group</span>
                  </button>
                )}
                {sidebarPrimaryGroups.length === 0 ? (
                  <p className="px-3.5 py-1.5 text-[11px] font-medium text-slate-400">
                    No groups in this desk yet
                  </p>
                ) : (
                  sidebarPrimaryGroups.slice(0, 6).map(g => {
                    const count = g.membersCount || g.members?.length || 0;
                    const pending = !isGroupApproved(g) && g.groupStatus !== 'rejected';
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => navigate(`/desks/${effectiveDeskId}/groups/${g.id}`)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-2xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GroupAvatarBadge
                            name={g.name}
                            avatar={g.avatar}
                            category={g.category}
                            sizeClass="w-6 h-6"
                            iconClass="w-3.5 h-3.5"
                            roundedClass="rounded-lg"
                          />
                          <span className="truncate">{g.name}</span>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                          {pending ? 'Pending' : count}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between px-3">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">PROJECT TEAMS</span>
                <span className="text-[10px] font-bold text-slate-400">{sidebarTeamGroups.length}</span>
              </div>
              <div className="space-y-1">
                {hasDeskAccess && effectiveDeskId && (
                  <button
                    type="button"
                    onClick={() => navigate(`/desks/${effectiveDeskId}/groups?create=1`)}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-2xl text-xs font-bold text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New team</span>
                  </button>
                )}
                {sidebarTeamGroups.length === 0 ? (
                  <p className="px-3.5 py-1.5 text-[11px] font-medium text-slate-400">
                    No project teams yet
                  </p>
                ) : (
                  sidebarTeamGroups.slice(0, 6).map(g => {
                    const count = g.membersCount || g.members?.length || 0;
                    const pending = !isGroupApproved(g) && g.groupStatus !== 'rejected';
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => navigate(`/desks/${effectiveDeskId}/groups/${g.id}`)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-2xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GroupAvatarBadge
                            name={g.name}
                            avatar={g.avatar}
                            category={g.category}
                            sizeClass="w-6 h-6"
                            iconClass="w-3.5 h-3.5"
                            roundedClass="rounded-lg"
                          />
                          <span className="truncate">{g.name}</span>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                          {pending ? 'Pending' : count}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* CENTER COLUMN — LIVE AVAILABILITY & 6x4 TIMETABLE MATRIX */}
          <LiveAvailabilityCard
            variant="desktop"
            activeView={activeView}
            viewRecords={viewRecords}
            loading={combinedAvailabilityLoading}
            error={combinedAvailabilityError}
            onRetry={() => setRetryNonce(n => n + 1)}
            currentPeriodInfo={currentPeriodInfo}
            nowMs={now.getTime()}
            viewerUid={activeUid}
            viewerRecord={viewerRecord}
            updatingOwnStatus={updatingOwnStatus}
            onToggleOwnStatus={handleToggleOwnStatus}
            onSelectSlot={(day, slot) => setSelectedSlot({ day, slot })}
          />

          {/* RIGHT COLUMN — MEMBERS & GROUPS */}
          <div className="space-y-4">
            <div className="bg-white rounded-[22px] p-5 border border-slate-200/80 shadow-2xs space-y-4">
              <div className="flex bg-slate-100 p-1 rounded-2xl text-xs font-bold">
                <button onClick={() => setRightTab('members')} className={`flex-1 py-2 rounded-xl transition-all cursor-pointer ${rightTab === 'members' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Members</button>
                <button onClick={() => setRightTab('chat')} className={`flex-1 py-2 rounded-xl transition-all cursor-pointer ${rightTab === 'chat' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Common chat</button>
                <button onClick={() => setRightTab('settings')} className={`flex-1 py-2 rounded-xl transition-all cursor-pointer ${rightTab === 'settings' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Desk info</button>
              </div>

              {rightTab === 'members' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>
                      {activeView === 'faculty'
                        ? 'Faculty'
                        : activeView === 'students'
                        ? 'Students'
                        : 'All Members'}{' '}
                      • {totalMembers}
                    </span>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={e => setMemberSearch(e.target.value)}
                      placeholder="Search members..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-10 pr-3 text-xs font-semibold text-slate-900 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-2.5">
                    {combinedAvailabilityLoading ? (
                      <div className="space-y-2">
                        <div className="h-14 rounded-2xl bg-slate-100 animate-pulse" />
                        <div className="h-14 rounded-2xl bg-slate-100 animate-pulse" />
                      </div>
                    ) : filteredUsers.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-4">
                        No members found in this view.
                      </p>
                    ) : (
                      filteredUsers.slice(0, 3).map(u => {
                        const isFree = u.status === 'free';
                        const displayName = resolveUserDisplayName(u, 'User');
                        const profilePath = buildMemberProfilePath(u.id, {
                          deskId: effectiveDeskId,
                          from: location.pathname
                        });
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => navigate(profilePath)}
                            className="w-full text-left flex items-center justify-between p-2.5 rounded-2xl bg-slate-50/70 hover:bg-blue-50/60 border border-slate-100 hover:border-blue-200 transition-colors gap-2 cursor-pointer group"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <UserAvatar
                                src={u.avatar}
                                name={displayName}
                                className="w-10 h-10 shrink-0"
                                roundedClassName="rounded-xl"
                              />
                              <div className="min-w-0">
                                <h4 className="font-extrabold text-slate-900 group-hover:text-[#2563EB] transition-colors text-xs truncate">{displayName}</h4>
                                <p className="text-[10px] text-slate-500 font-medium truncate">
                                  {(u.department || 'Campus').split(' ')[0]} – {u.year || u.designation || u.role}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                isFree
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isFree ? 'bg-emerald-500' : 'bg-rose-500'
                                }`}
                              />
                              {isFree ? 'Free' : 'Busy'}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                  <button
                    onClick={() => navigate(effectiveDeskId ? `/desks/${effectiveDeskId}/members` : '/members')}
                    className="w-full py-2 text-center text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>View all members</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {rightTab === 'chat' && (
                <div className="space-y-3">
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {deskChatLoading ? (
                      <div className="space-y-2">
                        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                      </div>
                    ) : deskChatError ? (
                      <p className="text-xs text-rose-600 font-semibold py-2">{deskChatError}</p>
                    ) : deskChatMessages.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-6">
                        No messages in this desk yet. Start the conversation!
                      </p>
                    ) : (
                      deskChatMessages.slice(-25).map(m => {
                        const senderDisplayName = resolveNameByUid(
                          m.senderId,
                          deskProfilesMap,
                          m.senderName,
                          'User'
                        );
                        const safeImg =
                          m.imageUrl && isSafeImageUrl(m.imageUrl) && !brokenChatImageIds[m.id]
                            ? m.imageUrl
                            : null;
                        const senderProfilePath = m.senderId
                          ? buildMemberProfilePath(m.senderId, {
                              deskId: effectiveDeskId,
                              from: location.pathname
                            })
                          : '';
                        return (
                          <div key={m.id} className="p-2.5 rounded-xl bg-slate-50 text-xs space-y-1.5 border border-slate-100">
                            <div className="flex items-center justify-between gap-2">
                              {senderProfilePath ? (
                                <button
                                  type="button"
                                  onClick={() => navigate(senderProfilePath)}
                                  className="flex items-center gap-2 min-w-0 cursor-pointer group text-left"
                                >
                                  <UserAvatar
                                    src={m.senderAvatar}
                                    name={senderDisplayName}
                                    className="w-6 h-6 shrink-0"
                                    roundedClassName="rounded-lg"
                                  />
                                  <span className="font-bold text-slate-900 group-hover:text-[#2563EB] transition-colors truncate">
                                    {senderDisplayName}
                                  </span>
                                </button>
                              ) : (
                                <div className="flex items-center gap-2 min-w-0">
                                  <UserAvatar
                                    src={m.senderAvatar}
                                    name={senderDisplayName}
                                    className="w-6 h-6 shrink-0"
                                    roundedClassName="rounded-lg"
                                  />
                                  <span className="font-bold text-slate-900 truncate">{senderDisplayName}</span>
                                </div>
                              )}
                              <span className="text-[10px] text-slate-400 shrink-0">{m.timestamp}</span>
                            </div>
                            {m.content && <p className="text-slate-700 whitespace-pre-wrap break-words">{m.content}</p>}
                            {safeImg ? (
                              <button
                                type="button"
                                onClick={() => setLightboxImage(safeImg)}
                                className="block rounded-lg overflow-hidden border border-slate-200 cursor-pointer hover:opacity-95 transition-opacity"
                              >
                                <img
                                  src={optimizeCloudinaryImageUrl(safeImg)}
                                  alt="Desk chat attachment"
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setBrokenChatImageIds(prev => ({ ...prev, [m.id]: true }))
                                  }
                                  className="max-h-36 w-auto object-cover rounded-lg"
                                />
                              </button>
                            ) : m.imageUrl && brokenChatImageIds[m.id] ? (
                              <p className="text-[10px] text-slate-400 italic">Attachment unavailable</p>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {isMessagingRestricted && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      <span>Messaging restricted</span>
                    </div>
                  )}

                  {chatSendError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold">
                      {chatSendError}
                    </div>
                  )}

                  {pendingChatAttachment && (
                    <div className="p-2 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={pendingChatAttachment.previewUrl}
                          alt="Attachment preview"
                          className="w-10 h-10 rounded-lg object-cover border border-white shrink-0"
                        />
                        <span className="text-[11px] font-bold text-blue-900 truncate">
                          {pendingChatAttachment.file.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={sendingChat || uploadingChatImage}
                        onClick={clearPendingChatAttachment}
                        className="p-1 rounded-lg bg-white text-slate-600 hover:bg-slate-100 border border-slate-200 cursor-pointer"
                        aria-label="Remove attached image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {uploadingChatImage && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-blue-700">
                        Uploading image... {chatUploadProgress ?? 0}%
                      </div>
                      <div className="w-full h-1 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-blue-600 transition-all duration-150"
                          style={{ width: `${chatUploadProgress ?? 10}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleSendChat} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isMessagingRestricted || uploadingChatImage || sendingChat}
                      onClick={() => chatFileInputRef.current?.click()}
                      title="Attach image"
                      aria-label="Attach image to desk chat"
                      className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer disabled:opacity-40 shrink-0"
                    >
                      <ImagePlus className="w-4 h-4" />
                    </button>
                    <input
                      type="text"
                      value={chatInput}
                      onChange={e => setChatInput(e.target.value)}
                      disabled={isMessagingRestricted || sendingChat}
                      placeholder={isMessagingRestricted ? 'Messaging restricted' : 'Type message...'}
                      className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-medium text-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={
                        isMessagingRestricted ||
                        sendingChat ||
                        uploadingChatImage ||
                        (!chatInput.trim() && !pendingChatAttachment)
                      }
                      className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-40 shrink-0 inline-flex items-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              )}

              {rightTab === 'settings' && (
                <div className="space-y-3 text-xs text-slate-600">
                  {currentDesk?.coverImage && isSafeImageUrl(currentDesk.coverImage) && (
                    <CoverBanner
                      src={currentDesk.coverImage}
                      alt={`${currentDesk.name} cover`}
                      heightClass="h-24"
                      className="rounded-xl border border-slate-200/80"
                    />
                  )}
                  <div className="p-3 bg-blue-50/50 rounded-2xl border border-blue-100 space-y-2">
                    <div className="flex items-center gap-2.5">
                      <DeskIconBadge
                        name={currentDesk?.name || 'Desk'}
                        avatar={currentDesk?.avatar}
                        iconKey={currentDesk?.iconKey}
                        sizeClass="w-9 h-9"
                        iconClass="w-4 h-4"
                      />
                      <div className="min-w-0">
                        <h5 className="font-extrabold text-blue-900 truncate">{currentDesk?.name}</h5>
                        <p className="text-[11px] font-semibold text-blue-700 truncate">
                          {currentDesk?.category}
                          {currentDesk?.department ? ` • ${currentDesk.department}` : ''}
                        </p>
                      </div>
                    </div>
                    <p className="text-slate-600 leading-relaxed">{currentDesk?.description}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white rounded-[22px] p-5 border border-slate-200/80 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-extrabold text-slate-900 text-sm">Groups & Teams</h4>
                <button
                  type="button"
                  onClick={() => navigate(effectiveDeskId ? `/desks/${effectiveDeskId}/groups` : '/groups')}
                  className="text-xs font-bold text-blue-600 hover:underline cursor-pointer flex items-center gap-0.5"
                >
                  <span>View all</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-2">
                {deskScopedGroups.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-center space-y-2">
                    <p className="text-xs font-semibold text-slate-500">
                      No groups created inside this Desk yet.
                    </p>
                    {hasDeskAccess && effectiveDeskId && (
                      <button
                        type="button"
                        onClick={() => navigate(`/desks/${effectiveDeskId}/groups?create=1`)}
                        className="text-xs font-extrabold text-blue-600 hover:underline cursor-pointer"
                      >
                        Create the first group →
                      </button>
                    )}
                  </div>
                ) : (
                  deskScopedGroups.slice(0, 4).map(g => {
                    const count = g.membersCount || g.members?.length || 0;
                    const pending = !isGroupApproved(g) && g.groupStatus !== 'rejected';
                    const archived = isGroupArchivedOrSuspended(g);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          navigate(
                            effectiveDeskId
                              ? `/desks/${effectiveDeskId}/groups/${g.id}`
                              : `/groups/${g.id}`
                          )
                        }
                        className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-slate-50 transition-all cursor-pointer group text-left gap-2"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <GroupAvatarBadge
                            name={g.name}
                            avatar={g.avatar}
                            category={g.category}
                            sizeClass="w-8 h-8"
                            iconClass="w-4 h-4"
                            roundedClass="rounded-xl"
                          />
                          <div className="min-w-0">
                            <span className="font-extrabold text-slate-800 text-xs block truncate">
                              {g.name}
                            </span>
                            {(pending || archived) && (
                              <span
                                className={`text-[10px] font-bold uppercase ${
                                  pending ? 'text-amber-600' : 'text-slate-400'
                                }`}
                              >
                                {pending ? 'Pending approval' : g.isSuspended ? 'Suspended' : 'Archived'}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-xs text-slate-500 shrink-0 tabular-nums">
                          {count} {count === 1 ? 'Member' : 'Members'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* =========================================================================
            4. DEDICATED MOBILE & TABLET RESPONSIVE LAYOUT (Visible on < 1024px)
           ======================================================================== */}
        <div className="block lg:hidden space-y-5 w-full max-w-full">
          {/* Mobile Role Filter Bar */}
          <div className="flex bg-white p-1 rounded-full border border-slate-200/80 text-xs font-bold shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveView('all')}
              className={`flex-1 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                activeView === 'all' ? 'bg-[#EBF2FF] text-[#2166E8]' : 'text-slate-600'
              }`}
            >
              All ({allDeskMembersCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveView('faculty')}
              className={`flex-1 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                activeView === 'faculty' ? 'bg-[#EBF2FF] text-[#2166E8]' : 'text-slate-600'
              }`}
            >
              Faculty ({facultyCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveView('students')}
              className={`flex-1 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                activeView === 'students' ? 'bg-[#EBF2FF] text-[#2166E8]' : 'text-slate-600'
              }`}
            >
              Students ({studentCount})
            </button>
          </div>

          {/* Mobile Live Availability + Horizontal 4-Slot Timetable Grid */}
          <LiveAvailabilityCard
            variant="mobile"
            activeView={activeView}
            viewRecords={viewRecords}
            loading={combinedAvailabilityLoading}
            error={combinedAvailabilityError}
            onRetry={() => setRetryNonce(n => n + 1)}
            currentPeriodInfo={currentPeriodInfo}
            nowMs={now.getTime()}
            viewerUid={activeUid}
            viewerRecord={viewerRecord}
            updatingOwnStatus={updatingOwnStatus}
            onToggleOwnStatus={handleToggleOwnStatus}
            onSelectSlot={(day, slot) => setSelectedSlot({ day, slot })}
          />

          {/* Mobile Members Directory Section */}
          <div className="bg-white rounded-[24px] p-5 shadow-sm border border-slate-200/80 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-slate-900 text-sm">Workspace Members</h3>
              <button
                onClick={() => navigate(effectiveDeskId ? `/desks/${effectiveDeskId}/members` : '/members')}
                className="text-xs font-extrabold text-blue-600 hover:underline cursor-pointer"
              >
                View All →
              </button>
            </div>

            <div className="flex gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
              {(['all', 'faculty', 'student'] as const).map(r => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setMobileMemberRole(r)}
                  className={`flex-1 py-1.5 rounded-lg capitalize cursor-pointer ${
                    mobileMemberRole === r ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {r === 'all' ? 'All' : r}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={mobileMemberSearch}
                onChange={e => setMobileMemberSearch(e.target.value)}
                placeholder="Search member..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-10 pr-3 text-xs font-semibold text-slate-900"
              />
            </div>

            <div className="space-y-2.5">
              {combinedAvailabilityLoading ? (
                <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
              ) : mobileFilteredUsers.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">No matching members.</p>
              ) : (
                mobileFilteredUsers.slice(0, 4).map(u => {
                  const isFree = u.status === 'free';
                  const displayName = resolveUserDisplayName(u, 'User');
                  const profilePath = buildMemberProfilePath(u.id, {
                    deskId: effectiveDeskId,
                    from: location.pathname
                  });
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => navigate(profilePath)}
                      className="w-full text-left flex items-center justify-between p-3 rounded-2xl bg-slate-50/80 hover:bg-blue-50/60 border border-slate-100 hover:border-blue-200 transition-colors gap-2 cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          src={u.avatar}
                          name={displayName}
                          className="w-10 h-10 shrink-0"
                          roundedClassName="rounded-xl"
                        />
                        <div className="min-w-0">
                          <h4 className="font-extrabold text-slate-900 group-hover:text-[#2563EB] transition-colors text-xs truncate">{displayName}</h4>
                          <p className="text-[10px] text-slate-500 font-medium truncate">
                            {(u.department || 'Campus').split(' ')[0]} • {u.year || u.designation || u.role}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                          isFree ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {isFree ? 'Free' : 'Busy'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Mobile Groups & Teams Section */}
          <div className="bg-white rounded-[24px] p-5 shadow-sm border border-slate-200/80 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-slate-900 text-sm">Groups & Teams</h3>
              <button
                type="button"
                onClick={() => navigate(effectiveDeskId ? `/desks/${effectiveDeskId}/groups` : '/groups')}
                className="text-xs font-extrabold text-blue-600 hover:underline cursor-pointer"
              >
                View All →
              </button>
            </div>

            <div className="space-y-2.5">
              {deskScopedGroups.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-center space-y-2">
                  <p className="text-xs font-semibold text-slate-500">
                    No groups in this Desk yet.
                  </p>
                  {hasDeskAccess && effectiveDeskId && (
                    <button
                      type="button"
                      onClick={() => navigate(`/desks/${effectiveDeskId}/groups?create=1`)}
                      className="text-xs font-extrabold text-blue-600 hover:underline cursor-pointer"
                    >
                      Create Group →
                    </button>
                  )}
                </div>
              ) : (
                deskScopedGroups.slice(0, 6).map(g => {
                  const count = g.membersCount || g.members?.length || 0;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() =>
                        navigate(
                          effectiveDeskId
                            ? `/desks/${effectiveDeskId}/groups/${g.id}`
                            : `/groups/${g.id}`
                        )
                      }
                      className="w-full p-3.5 rounded-2xl bg-slate-50 hover:bg-blue-50/50 border border-slate-100 transition-all cursor-pointer flex items-center justify-between text-left gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <GroupAvatarBadge
                          name={g.name}
                          avatar={g.avatar}
                          category={g.category}
                          sizeClass="w-10 h-10"
                          iconClass="w-5 h-5"
                          roundedClass="rounded-xl"
                        />
                        <div className="min-w-0">
                          <h4 className="font-extrabold text-slate-900 text-xs truncate">{g.name}</h4>
                          <p className="text-[10px] text-slate-500 truncate">
                            {count} {count === 1 ? 'Member' : 'Members'} • {g.room || g.category}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Mobile Common Chat Section */}
          <div className="bg-white rounded-[24px] p-5 shadow-sm border border-slate-200/80 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-slate-900 text-sm">Desk Common Chat</h3>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                Live
              </span>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {deskChatLoading ? (
                <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
              ) : deskChatMessages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  No messages in this desk yet.
                </p>
              ) : (
                deskChatMessages.slice(-15).map(m => {
                  const senderDisplayName = resolveNameByUid(
                    m.senderId,
                    deskProfilesMap,
                    m.senderName,
                    'User'
                  );
                  const safeImg =
                    m.imageUrl && isSafeImageUrl(m.imageUrl) && !brokenChatImageIds[m.id]
                      ? m.imageUrl
                      : null;
                  const senderProfilePath = m.senderId
                    ? buildMemberProfilePath(m.senderId, {
                        deskId: effectiveDeskId,
                        from: location.pathname
                      })
                    : '';
                  return (
                    <div key={m.id} className="p-2.5 rounded-xl bg-slate-50 text-xs space-y-1.5 border border-slate-100">
                      <div className="flex items-center justify-between gap-2">
                        {senderProfilePath ? (
                          <button
                            type="button"
                            onClick={() => navigate(senderProfilePath)}
                            className="font-bold text-slate-900 hover:text-[#2563EB] transition-colors truncate cursor-pointer text-left"
                          >
                            {senderDisplayName}
                          </button>
                        ) : (
                          <span className="font-bold text-slate-900 truncate">{senderDisplayName}</span>
                        )}
                        <span className="text-[10px] text-slate-400 shrink-0">{m.timestamp}</span>
                      </div>
                      {m.content && <p className="text-slate-700 whitespace-pre-wrap break-words">{m.content}</p>}
                      {safeImg && (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(safeImg)}
                          className="block rounded-lg overflow-hidden border border-slate-200 cursor-pointer"
                        >
                          <img
                            src={optimizeCloudinaryImageUrl(safeImg)}
                            alt="Desk chat attachment"
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenChatImageIds(prev => ({ ...prev, [m.id]: true }))
                            }
                            className="max-h-36 w-auto object-cover rounded-lg"
                          />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {chatSendError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                {chatSendError}
              </div>
            )}

            {pendingChatAttachment && (
              <div className="p-2 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={pendingChatAttachment.previewUrl}
                    alt="Attachment preview"
                    className="w-10 h-10 rounded-lg object-cover border border-white shrink-0"
                  />
                  <span className="text-xs font-bold text-blue-900 truncate">
                    {pendingChatAttachment.file.name}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={sendingChat || uploadingChatImage}
                  onClick={clearPendingChatAttachment}
                  className="p-1 rounded-lg bg-white text-slate-600 border border-slate-200 cursor-pointer"
                  aria-label="Remove attached image"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {uploadingChatImage && (
              <div className="text-[11px] font-bold text-blue-700">
                Uploading image... {chatUploadProgress ?? 0}%
              </div>
            )}

            <form onSubmit={handleSendChat} className="flex items-center gap-2">
              <button
                type="button"
                disabled={isMessagingRestricted || uploadingChatImage || sendingChat}
                onClick={() => chatFileInputRef.current?.click()}
                aria-label="Attach image to desk chat"
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer disabled:opacity-40 shrink-0"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                disabled={isMessagingRestricted || sendingChat}
                placeholder={isMessagingRestricted ? 'Messaging restricted' : 'Message desk...'}
                className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-medium text-slate-900"
              />
              <button
                type="submit"
                disabled={
                  isMessagingRestricted ||
                  sendingChat ||
                  uploadingChatImage ||
                  (!chatInput.trim() && !pendingChatAttachment)
                }
                className="px-3.5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer disabled:opacity-40 shrink-0"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* =========================================
          5. INTERACTIVE AVAILABILITY DETAIL DRAWER
         ========================================= */}
      {selectedSlot && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col justify-between border-l border-slate-200 animate-in slide-in-from-right duration-300">
            {/* Drawer Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50 to-indigo-50">
              <div className="space-y-1">
                <span className="inline-block px-3 py-1 rounded-full bg-blue-600 text-white font-extrabold text-[10px] uppercase tracking-wider">
                  {selectedSlot.day} • {selectedSlot.slot.id}
                </span>
                <h3 className="text-xl font-black text-[#101B43] tracking-tight">
                  Availability Inspector
                </h3>
                <p className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-blue-600" /> {selectedSlot.slot.timeRange}
                </p>
              </div>

              <button
                onClick={() => setSelectedSlot(null)}
                className="p-2 rounded-full bg-white hover:bg-slate-100 text-slate-600 shadow-xs transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Summary Cards */}
            <div className="p-6 border-b border-slate-100 bg-slate-50/50 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#EBF7EE] p-4 rounded-2xl border border-emerald-200">
                  <span className="text-[11px] font-extrabold text-emerald-800 uppercase">Free Members</span>
                  <h3 className="text-2xl font-black text-[#16803D] mt-1 tabular-nums">{slotFreeCount}</h3>
                </div>
                <div className="bg-[#FDF2F2] p-4 rounded-2xl border border-rose-200">
                  <span className="text-[11px] font-extrabold text-rose-800 uppercase">Busy Members</span>
                  <h3 className="text-2xl font-black text-[#D92D35] mt-1 tabular-nums">{slotBusyCount}</h3>
                </div>
              </div>

              {/* Filters inside drawer */}
              <div className="space-y-2 pt-2">
                <div className="relative">
                  <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={drawerSearch}
                    onChange={e => setDrawerSearch(e.target.value)}
                    placeholder="Search member by name or dept..."
                    className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pl-10 pr-3 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex bg-white p-1 rounded-xl border border-slate-200 font-bold flex-1">
                    <button
                      onClick={() => setDrawerRoleFilter('all')}
                      className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer ${drawerRoleFilter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
                    >
                      All Roles
                    </button>
                    <button
                      onClick={() => setDrawerRoleFilter('students')}
                      className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer ${drawerRoleFilter === 'students' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
                    >
                      Students
                    </button>
                    <button
                      onClick={() => setDrawerRoleFilter('faculty')}
                      className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer ${drawerRoleFilter === 'faculty' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
                    >
                      Faculty
                    </button>
                  </div>

                  <select
                    value={drawerStatusFilter}
                    onChange={e => setDrawerStatusFilter(e.target.value as 'all' | 'free' | 'busy')}
                    className="bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-700 focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Status</option>
                    <option value="free">Free Only</option>
                    <option value="busy">Busy Only</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Drawer Member List */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>Matching Members ({filteredDrawerMembers.length})</span>
                <span>Status</span>
              </div>

              {filteredDrawerMembers.length > 0 ? (
                filteredDrawerMembers.map(m => {
                  const memberName = resolveNameByUid(m.uid, deskProfilesMap, m.name, 'User');
                  const profilePath = buildMemberProfilePath(m.uid, {
                    deskId: effectiveDeskId,
                    from: location.pathname
                  });
                  return (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => {
                        setSelectedSlot(null);
                        navigate(profilePath);
                      }}
                      className="w-full text-left flex items-center justify-between p-3 rounded-2xl bg-white border border-slate-100 shadow-2xs hover:border-blue-300 hover:bg-blue-50/40 transition-all gap-3 cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          src={m.avatar}
                          name={memberName}
                          className="w-11 h-11 shrink-0"
                          roundedClassName="rounded-xl"
                        />
                        <div className="min-w-0">
                          <h4 className="font-black text-slate-900 group-hover:text-[#2563EB] transition-colors text-xs truncate">{memberName}</h4>
                          <p className="text-[10px] text-slate-500 font-semibold truncate">
                            {m.department || 'Campus'} • {m.year || m.designation || m.role}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate mt-0.5">{m.reason}</p>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {m.slotStatus === 'free' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-extrabold border border-emerald-200">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Free
                          </span>
                        ) : m.slotStatus === 'busy' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-[11px] font-extrabold border border-rose-200">
                            <span className="w-2 h-2 rounded-full bg-rose-500" /> Busy
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-extrabold border border-slate-200">
                            Unavailable
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="text-center py-12 text-slate-400 text-xs font-semibold">
                  No members found matching your search criteria.
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Saveetha Engineering College • Sync Desk</span>
              <button
                onClick={() => setSelectedSlot(null)}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold rounded-xl transition-colors cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      <ImageLightboxModal
        imageUrl={lightboxImage}
        alt="Desk chat attachment"
        onClose={() => setLightboxImage(null)}
      />

      {/* Bottom Navigation for Mobile */}
      <BottomNav />
    </div>
  );
};
