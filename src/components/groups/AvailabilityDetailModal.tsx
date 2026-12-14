import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Clock, ExternalLink, MessageCircle, Phone, Search, Users, X } from 'lucide-react';
import {
  DayOfWeek,
  GroupEvaluatedMember,
  GroupSmartAvailabilitySummary,
  DAYS_OF_WEEK,
  GROUP_PERIOD_SLOTS
} from '../../utils/groupAvailability';
import { TimetableSlotMeta } from '../../services/availabilityService';
import { buildMemberProfilePath } from '../../utils/memberProfile';
import { useUserProfilesMap } from '../../hooks/useUserProfilesMap';
import { resolveNameByUid } from '../../utils/userDisplayName';
import { UserAvatar } from '../common/UserAvatar';

interface AvailabilityDetailModalProps {
  isOpen: boolean;
  deskId?: string;
  groupId?: string;
  groupName: string;
  leaderId: string;
  summary: GroupSmartAvailabilitySummary;
  selectedCell?: { day: DayOfWeek; slot: TimetableSlotMeta } | null;
  onClose: () => void;
}

const MemberContactRow: React.FC<{
  member: GroupEvaluatedMember;
  displayName: string;
  isLeader: boolean;
  badgeStyle: string;
  badgeText: string;
  onOpenProfile: (uid: string) => void;
}> = ({ member, displayName, isLeader, badgeStyle, badgeText, onOpenProfile }) => {
  const idTag =
    member.role === 'faculty'
      ? member.employeeId
        ? `ID: ${member.employeeId}`
        : null
      : member.regNumber
      ? `Reg: ${member.regNumber}`
      : null;

  return (
    <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/70 hover:border-blue-200 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onOpenProfile(member.uid)}
          aria-label={`View profile of ${displayName}`}
          className="shrink-0 rounded-xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <UserAvatar
            src={member.avatar}
            name={displayName}
            className="w-10 h-10 shrink-0 hover:opacity-90 transition-opacity"
            roundedClassName="rounded-xl"
          />
        </button>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenProfile(member.uid)}
              className="text-xs sm:text-sm font-extrabold text-slate-900 hover:text-[#2563EB] truncate cursor-pointer transition-colors text-left"
            >
              {displayName}
            </button>
            {isLeader && (
              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold">
                Leader
              </span>
            )}
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${badgeStyle}`}>
              {badgeText}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium truncate">
            {[member.department, member.year || member.designation || member.role, idTag]
              .filter(Boolean)
              .join(' • ')}
          </p>
          <p className="text-[11px] font-semibold text-slate-700">{member.reason}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0 sm:justify-end">
        {member.telHref && (
          <a
            href={member.telHref}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-extrabold transition-colors"
            title={`Call ${member.displayPhone}`}
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Call</span>
          </a>
        )}
        {member.whatsappHref && (
          <a
            href={member.whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-extrabold transition-colors"
            title="Message on WhatsApp"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </a>
        )}
        <button
          type="button"
          onClick={() => onOpenProfile(member.uid)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-extrabold cursor-pointer transition-colors"
        >
          <span>Profile</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const AvailabilityDetailModal: React.FC<AvailabilityDetailModalProps> = ({
  isOpen,
  deskId,
  groupId,
  groupName,
  leaderId,
  summary,
  selectedCell,
  onClose
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState('');

  const [activeDay, setActiveDay] = useState<DayOfWeek>(
    selectedCell?.day || summary.currentDay || 'Monday'
  );
  const [activeSlotId, setActiveSlotId] = useState<string>(
    selectedCell?.slot?.id || summary.currentSlot?.id || 'P1'
  );

  useEffect(() => {
    if (!isOpen) return;
    if (selectedCell) {
      setActiveDay(selectedCell.day);
      setActiveSlotId(selectedCell.slot.id);
    } else if (summary.currentDay && summary.currentSlot) {
      setActiveDay(summary.currentDay);
      setActiveSlotId(summary.currentSlot.id);
    }
    setSearch('');
  }, [isOpen, selectedCell, summary.currentDay, summary.currentSlot]);

  const handleOpenMemberProfile = (uid: string) => {
    onClose();
    navigate(
      buildMemberProfilePath(uid, {
        deskId,
        groupId,
        from: location.pathname
      })
    );
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const memberUids = useMemo(
    () => summary.allMembers.map(m => m.uid),
    [summary.allMembers]
  );
  const profilesMap = useUserProfilesMap(memberUids);

  if (!isOpen) return null;

  const currentSlotCell =
    summary.matrix[activeDay]?.[activeSlotId] ||
    summary.matrix['Monday']['P1'];

  const slotMeta = GROUP_PERIOD_SLOTS.find(s => s.id === activeSlotId) || GROUP_PERIOD_SLOTS[0];

  const getMemberName = (m: GroupEvaluatedMember) =>
    resolveNameByUid(m.uid, profilesMap, m.name, 'User');

  const q = search.trim().toLowerCase();
  const matches = (m: GroupEvaluatedMember) =>
    !q ||
    getMemberName(m).toLowerCase().includes(q) ||
    m.department.toLowerCase().includes(q) ||
    (m.regNumber || '').toLowerCase().includes(q) ||
    (m.employeeId || '').toLowerCase().includes(q) ||
    m.reason.toLowerCase().includes(q);

  const freeList = currentSlotCell.freeMembers.filter(matches);
  const busyList = currentSlotCell.busyMembers.filter(matches);
  const awayList = currentSlotCell.awayMembers.filter(matches);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-availability-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-[28px] border border-slate-200 shadow-2xl w-full max-w-2xl my-auto overflow-hidden flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4 bg-gradient-to-r from-blue-50/80 to-indigo-50/70">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
              <Clock className="w-3 h-3" />
              <span>{activeDay} • {slotMeta.id} ({slotMeta.timeRange})</span>
            </div>
            <h2
              id="smart-availability-modal-title"
              className="text-lg sm:text-xl font-black text-[#101B43] tracking-tight"
            >
              {groupName} — Timetable Slot Inspection
            </h2>
            <p className="text-xs text-slate-600 font-medium">
              Strict group-only availability • {summary.formattedDateTime}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close availability details"
            className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/80 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3.5 border-b border-slate-100 bg-slate-50/60 space-y-3">
          {/* Day & Slot Selectors */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mr-1">Day:</span>
              {DAYS_OF_WEEK.map(day => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setActiveDay(day)}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    activeDay === day
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mr-1">Period:</span>
              {GROUP_PERIOD_SLOTS.map(slot => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => setActiveSlotId(slot.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    activeSlotId === slot.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {slot.id} ({slot.timeRange})
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center pt-1">
            <div className="rounded-xl bg-[#EBF7EE] border border-emerald-200/80 py-2 px-3">
              <div className="text-[10px] font-extrabold text-emerald-800 uppercase">Free</div>
              <div className="text-lg font-black text-[#16803D] tabular-nums">
                {currentSlotCell.freeCount}
              </div>
            </div>
            <div className="rounded-xl bg-[#FDF2F2] border border-rose-200/80 py-2 px-3">
              <div className="text-[10px] font-extrabold text-rose-800 uppercase">Busy / Class</div>
              <div className="text-lg font-black text-[#D92D35] tabular-nums">
                {currentSlotCell.busyCount}
              </div>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 py-2 px-3">
              <div className="text-[10px] font-extrabold text-slate-600 uppercase">
                Away / Offline
              </div>
              <div className="text-lg font-black text-slate-800 tabular-nums">
                {currentSlotCell.awayCount}
              </div>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search group members by name, department, or ID..."
              className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pl-10 pr-4 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {summary.totalMembers === 0 ? (
            <div className="text-center py-8 space-y-2">
              <Users className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No members in this group yet.</p>
            </div>
          ) : freeList.length === 0 && busyList.length === 0 && awayList.length === 0 ? (
            <div className="text-center py-8 space-y-1">
              <p className="text-sm font-bold text-slate-700">No members match "{search}"</p>
            </div>
          ) : (
            <>
              <section className="space-y-2.5">
                <h3 className="text-xs font-black text-emerald-800 uppercase tracking-wider flex items-center justify-between">
                  <span>Free Now ({freeList.length})</span>
                </h3>
                {freeList.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-100">
                    No group members are free during {activeDay} {activeSlotId}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {freeList.map(m => (
                      <MemberContactRow
                        key={m.uid}
                        member={m}
                        displayName={getMemberName(m)}
                        isLeader={m.uid === leaderId}
                        badgeStyle="bg-emerald-50 text-emerald-700 border-emerald-200"
                        badgeText="Free"
                        onOpenProfile={handleOpenMemberProfile}
                      />
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-2.5">
                <h3 className="text-xs font-black text-rose-800 uppercase tracking-wider">
                  <span>Busy / In Class ({busyList.length})</span>
                </h3>
                {busyList.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-100">
                    No group members are busy or in class during {activeDay} {activeSlotId}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {busyList.map(m => (
                      <MemberContactRow
                        key={m.uid}
                        member={m}
                        displayName={getMemberName(m)}
                        isLeader={m.uid === leaderId}
                        badgeStyle="bg-rose-50 text-rose-700 border-rose-200"
                        badgeText="Busy / Class"
                        onOpenProfile={handleOpenMemberProfile}
                      />
                    ))}
                  </div>
                )}
              </section>

              {awayList.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider">
                    <span>Away / Offline / Timetable Pending ({awayList.length})</span>
                  </h3>
                  <div className="space-y-2">
                    {awayList.map(m => (
                      <MemberContactRow
                        key={m.uid}
                        member={m}
                        displayName={getMemberName(m)}
                        isLeader={m.uid === leaderId}
                        badgeStyle="bg-slate-100 text-slate-700 border-slate-200"
                        badgeText="Away"
                        onOpenProfile={handleOpenMemberProfile}
                      />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
