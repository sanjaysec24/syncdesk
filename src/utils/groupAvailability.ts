import {
  FacultyPeriodId,
  PeriodSlot,
  Role,
  User
} from '../types';
import type { DayOfWeek } from '../types';
import type {
  CurrentPeriodInfo,
  MemberAvailabilityRecord,
  TimetableSlotMeta
} from '../services/availabilityService';
import { normalizeTelPhone, normalizeWhatsAppUrl } from './groupGovernance';
import { resolveUserDisplayName } from './userDisplayName';

export type { DayOfWeek };

export const ACTIVE_PRESENCE_WINDOW_MS = 5 * 60 * 1000;

export const GROUP_PERIOD_SLOTS: TimetableSlotMeta[] = [
  {
    id: 'P1',
    label: 'P1',
    timeRange: '8:00 AM – 9:30 AM',
    startMin: 8 * 60,
    endMin: 9 * 60 + 30
  },
  {
    id: 'P2',
    label: 'P2',
    timeRange: '9:45 AM – 11:15 AM',
    startMin: 9 * 60 + 45,
    endMin: 11 * 60 + 15
  },
  {
    id: 'P3',
    label: 'P3',
    timeRange: '1:15 PM – 2:45 PM',
    startMin: 13 * 60 + 15,
    endMin: 14 * 60 + 45
  },
  {
    id: 'P4',
    label: 'P4',
    timeRange: '3:00 PM – 4:30 PM',
    startMin: 15 * 60,
    endMin: 16 * 60 + 30
  }
];

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

const JS_DAY_TO_DAY_OF_WEEK: Record<number, DayOfWeek> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday'
};

export const getCurrentAcademicPeriodInfo = (now: Date = new Date()): CurrentPeriodInfo => {
  const currentDay = JS_DAY_TO_DAY_OF_WEEK[now.getDay()] || null;
  const minutes = now.getHours() * 60 + now.getMinutes();

  const currentSlot = currentDay
    ? GROUP_PERIOD_SLOTS.find(slot => minutes >= slot.startMin && minutes < slot.endMin) || null
    : null;

  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
  const formattedTime = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });

  return {
    currentDay,
    currentSlot,
    formattedDateTime: `${formattedDate} • ${formattedTime}`,
    noActiveMessage: !currentDay ? 'No active period (Sunday)' : 'No active period'
  };
};

export type GroupMemberAvailabilityCategory = 'free' | 'busy' | 'away';

export interface GroupEvaluatedMember {
  uid: string;
  name: string;
  role: Role;
  department: string;
  year?: string;
  designation?: string;
  regNumber?: string;
  employeeId?: string;
  avatar: string;
  category: GroupMemberAvailabilityCategory;
  reason: string;
  hasTimetable: boolean;
  presenceOnline: boolean;
  liveUserStatus: User['status'];
  telHref: string | null;
  whatsappHref: string | null;
  displayPhone: string | null;
}

export interface SlotAvailabilityCell {
  day: DayOfWeek;
  slotId: string;
  slotLabel: string;
  timeRange: string;
  freeCount: number;
  busyCount: number;
  awayCount: number;
  freeMembers: GroupEvaluatedMember[];
  busyMembers: GroupEvaluatedMember[];
  awayMembers: GroupEvaluatedMember[];
  allMembers: GroupEvaluatedMember[];
}

export type WeeklyTimetableMatrix = Record<string, Record<string, SlotAvailabilityCell>>;

export interface GroupSmartAvailabilitySummary {
  isWithinScheduledHours: boolean;
  statusHeadline: string;
  periodLabel: string;
  formattedDateTime: string;
  currentDay: DayOfWeek | null;
  currentSlot: TimetableSlotMeta | null;
  totalMembers: number;
  freeCount: number;
  busyCount: number;
  awayCount: number;
  freeMembers: GroupEvaluatedMember[];
  busyMembers: GroupEvaluatedMember[];
  awayMembers: GroupEvaluatedMember[];
  allMembers: GroupEvaluatedMember[];
  matrix: WeeklyTimetableMatrix;
  days: DayOfWeek[];
  slots: TimetableSlotMeta[];
}

const parseTimeTokenToMinutes = (token: string): number | null => {
  const match = token.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const mins = Number(match[2]);
  const meridiem = match[3].toUpperCase();
  if (Number.isNaN(hours) || Number.isNaN(mins)) return null;
  if (meridiem === 'PM' && hours !== 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return hours * 60 + mins;
};

const timeRangeOverlapsSlot = (timeRange: string | undefined, slot: TimetableSlotMeta): boolean => {
  if (!timeRange) return false;
  const parts = timeRange.split(/\s*[–-]\s*/);
  if (parts.length !== 2) return false;
  const start = parseTimeTokenToMinutes(parts[0]);
  const end = parseTimeTokenToMinutes(parts[1]);
  if (start === null || end === null) return false;
  return start < slot.endMin && end > slot.startMin;
};

const inspectTimetableForSlot = (
  record: MemberAvailabilityRecord,
  day: DayOfWeek,
  slot: TimetableSlotMeta
): { hasTimetable: boolean; scheduledBusyReason: string | null } => {
  const tt = record.timetable;
  const user = record.user;

  const offDays = Array.isArray(tt?.weeklyOffDays)
    ? tt.weeklyOffDays
    : Array.isArray(user?.weeklyOffDays)
    ? user.weeklyOffDays
    : [];

  const facultyClasses = Array.isArray(tt?.facultyClasses)
    ? tt.facultyClasses
    : Array.isArray(tt?.facultyTimetableClasses)
    ? tt.facultyTimetableClasses
    : Array.isArray(user?.facultyTimetableClasses)
    ? user.facultyTimetableClasses
    : [];

  const studentClasses = Array.isArray(tt?.classes)
    ? tt.classes
    : Array.isArray(tt?.studentClasses)
    ? tt.studentClasses
    : [];

  const daySchedule: PeriodSlot[] =
    tt?.schedule && Array.isArray(tt.schedule[day]) ? (tt.schedule[day] as PeriodSlot[]) : [];

  const scheduleHasEntries = Boolean(
    tt?.schedule &&
      Object.values(tt.schedule).some(arr => Array.isArray(arr) && arr.length > 0)
  );

  const hasValidTimetable = Boolean(
    user?.timetableSubmitted ||
      user?.timetableCompleted ||
      tt?.status === 'FINALIZED' ||
      tt?.status === 'SUBMITTED' ||
      facultyClasses.length > 0 ||
      studentClasses.length > 0 ||
      offDays.length > 0 ||
      scheduleHasEntries
  );

  if (!hasValidTimetable) {
    return { hasTimetable: false, scheduledBusyReason: null };
  }

  if (offDays.includes(day)) {
    return { hasTimetable: true, scheduledBusyReason: 'Weekly off day' };
  }

  const facultyConflict = facultyClasses.find(
    entry => entry.day === day && (entry.periodId === slot.id || entry.slotId === slot.id)
  );
  if (facultyConflict) {
    const label = [facultyConflict.subCode, facultyConflict.subName].filter(Boolean).join(' · ');
    return {
      hasTimetable: true,
      scheduledBusyReason: label ? `Class: ${label}` : `Scheduled class (${slot.id})`
    };
  }

  const studentConflict = studentClasses.find(
    entry =>
      Array.isArray(entry.days) &&
      entry.days.includes(day) &&
      Array.isArray(entry.slots) &&
      entry.slots.includes(slot.id as FacultyPeriodId)
  );
  if (studentConflict) {
    const label = [studentConflict.subCode, studentConflict.subName].filter(Boolean).join(' · ');
    return {
      hasTimetable: true,
      scheduledBusyReason: label ? `Class: ${label}` : `Scheduled class (${slot.id})`
    };
  }

  if (daySchedule.length > 0) {
    const slotNumber = Number(slot.id.replace('P', ''));
    const matchingPeriods = daySchedule.filter(p => {
      if (timeRangeOverlapsSlot(p.timeRange, slot)) return true;
      if (!p.timeRange && p.periodNumber === slotNumber) return true;
      return false;
    });
    const busyPeriod = matchingPeriods.find(
      p => p.type === 'lecture' || p.type === 'lab' || p.type === 'meeting' || p.type === 'project'
    );
    if (busyPeriod) {
      const label = [busyPeriod.code, busyPeriod.title].filter(Boolean).join(' · ');
      return {
        hasTimetable: true,
        scheduledBusyReason: label ? `Class: ${label}` : `Scheduled session (${slot.id})`
      };
    }
  }

  return { hasTimetable: true, scheduledBusyReason: null };
};

export const isPresenceActiveNow = (
  record: MemberAvailabilityRecord,
  nowMs: number
): boolean => {
  const presence = record.presence;
  if (!presence) return false;
  if (presence.active !== true) return false;
  if (typeof presence.lastActiveAt !== 'number' || !Number.isFinite(presence.lastActiveAt)) {
    return false;
  }
  return nowMs - presence.lastActiveAt <= ACTIVE_PRESENCE_WINDOW_MS;
};

const formatExplicitBusyStatus = (status: User['status']): string => {
  if (status === 'in-class') return 'Live status set to In Class';
  if (status === 'in-lab') return 'Live status set to In Lab';
  return 'Live status set to Busy';
};

export const evaluateGroupMemberForSlot = (
  record: MemberAvailabilityRecord,
  day: DayOfWeek,
  slot: TimetableSlotMeta,
  nowMs: number,
  isCurrentSlot: boolean
): GroupEvaluatedMember => {
  const user = record.user;
  const role: Role = user?.role || record.fallbackRole || 'student';
  const liveUserStatus: User['status'] = user?.status || 'offline';
  const presenceOnline = isPresenceActiveNow(record, nowMs);

  const showPhoneAllowed = user?.privacySettings?.showPhone !== false;
  const showWhatsappAllowed = user?.privacySettings?.showWhatsapp !== false;

  const telPhone = showPhoneAllowed ? normalizeTelPhone(user?.phone) : null;
  const whatsappHref = showWhatsappAllowed
    ? normalizeWhatsAppUrl(user?.whatsappNumber, user?.phone)
    : null;

  const baseMember = {
    uid: record.uid,
    name: resolveUserDisplayName(user, 'User'),
    role,
    department: user?.department || '',
    year: user?.year,
    designation: user?.designation,
    regNumber: user?.regNumber,
    employeeId: user?.employeeId,
    avatar: user?.avatar || '',
    presenceOnline,
    liveUserStatus,
    telHref: telPhone ? `tel:${telPhone}` : null,
    whatsappHref,
    displayPhone: telPhone
  };

  if (!user) {
    return {
      ...baseMember,
      category: 'away',
      hasTimetable: false,
      reason: record.userError || 'Member profile unavailable'
    };
  }

  const isExplicitBusy =
    liveUserStatus === 'busy' || liveUserStatus === 'in-class' || liveUserStatus === 'in-lab';

  const { hasTimetable, scheduledBusyReason } = inspectTimetableForSlot(record, day, slot);

  if (scheduledBusyReason) {
    return {
      ...baseMember,
      category: 'busy',
      hasTimetable,
      reason: scheduledBusyReason
    };
  }

  if (isExplicitBusy && isCurrentSlot) {
    return {
      ...baseMember,
      category: 'busy',
      hasTimetable,
      reason: formatExplicitBusyStatus(liveUserStatus)
    };
  }

  if (!hasTimetable) {
    return {
      ...baseMember,
      category: 'away',
      hasTimetable: false,
      reason: record.timetableError ? 'Timetable unavailable' : 'Timetable not submitted'
    };
  }

  if (isCurrentSlot && (liveUserStatus === 'offline' || !presenceOnline)) {
    return {
      ...baseMember,
      category: 'away',
      hasTimetable: true,
      reason:
        liveUserStatus === 'offline' ? 'Live status set to Offline' : 'Offline / inactive presence'
    };
  }

  return {
    ...baseMember,
    category: 'free',
    hasTimetable: true,
    reason: isCurrentSlot ? `Free during ${slot.id} • Online` : `Free in timetable (${slot.id})`
  };
};

export const computeGroupSmartAvailability = (
  records: MemberAvailabilityRecord[],
  groupMemberIds: string[],
  now: Date = new Date()
): GroupSmartAvailabilitySummary => {
  const uniqueMemberIds = Array.from(new Set(groupMemberIds.map(String).filter(Boolean)));
  const memberSet = new Set(uniqueMemberIds);
  const recordByUid = new Map<string, MemberAvailabilityRecord>();

  records.forEach(rec => {
    if (memberSet.has(rec.uid) && !recordByUid.has(rec.uid)) {
      recordByUid.set(rec.uid, rec);
    }
  });

  const scopedRecords: MemberAvailabilityRecord[] = uniqueMemberIds.map(
    uid =>
      recordByUid.get(uid) || {
        uid,
        fallbackRole: 'student',
        user: null,
        timetable: null,
        presence: null,
        userLoaded: true,
        timetableLoaded: true,
        presenceLoaded: true,
        userError: 'Member data unavailable',
        timetableError: null
      }
  );

  const currentInfo = getCurrentAcademicPeriodInfo(now);
  const nowMs = now.getTime();
  const isWithinScheduledHours = Boolean(currentInfo.currentDay && currentInfo.currentSlot);

  const matrix: WeeklyTimetableMatrix = {};

  DAYS_OF_WEEK.forEach(day => {
    matrix[day] = {};
    GROUP_PERIOD_SLOTS.forEach(slot => {
      const isCurrentSlotCell =
        currentInfo.currentDay === day && currentInfo.currentSlot?.id === slot.id;

      const evaluatedSlot = scopedRecords.map(rec =>
        evaluateGroupMemberForSlot(rec, day, slot, nowMs, isCurrentSlotCell)
      );
      const freeM = evaluatedSlot.filter(m => m.category === 'free');
      const busyM = evaluatedSlot.filter(m => m.category === 'busy');
      const awayM = evaluatedSlot.filter(m => m.category === 'away');

      matrix[day][slot.id] = {
        day,
        slotId: slot.id,
        slotLabel: slot.label,
        timeRange: slot.timeRange,
        freeCount: freeM.length,
        busyCount: busyM.length,
        awayCount: awayM.length,
        freeMembers: freeM,
        busyMembers: busyM,
        awayMembers: awayM,
        allMembers: evaluatedSlot
      };
    });
  });

  const activeCell =
    currentInfo.currentDay && currentInfo.currentSlot
      ? matrix[currentInfo.currentDay]?.[currentInfo.currentSlot.id]
      : null;

  const defaultEvaluated = scopedRecords.map(rec =>
    evaluateGroupMemberForSlot(rec, currentInfo.currentDay || 'Monday', currentInfo.currentSlot || GROUP_PERIOD_SLOTS[0], nowMs, false)
  );

  const freeMembers = isWithinScheduledHours && activeCell ? activeCell.freeMembers : [];
  const busyMembers = isWithinScheduledHours && activeCell ? activeCell.busyMembers : [];
  const awayMembers = isWithinScheduledHours && activeCell ? activeCell.awayMembers : defaultEvaluated;
  const evaluated = isWithinScheduledHours && activeCell ? activeCell.allMembers : defaultEvaluated;

  const periodLabel = isWithinScheduledHours
    ? `${currentInfo.currentDay} • ${currentInfo.currentSlot!.id} (${currentInfo.currentSlot!.timeRange})`
    : !currentInfo.currentDay
    ? 'Outside scheduled hours (Sunday)'
    : 'Outside scheduled hours';

  let statusHeadline = 'Outside scheduled hours';
  if (isWithinScheduledHours) {
    if (uniqueMemberIds.length === 0) {
      statusHeadline = 'No group members yet';
    } else if (freeMembers.length > 0) {
      statusHeadline = `${freeMembers.length} of ${uniqueMemberIds.length} member${
        uniqueManagerOrPlural(uniqueMemberIds.length)
      } free now`;
    } else if (busyMembers.length > 0) {
      statusHeadline = `All ${busyMembers.length} scheduled member${
        busyMembers.length === 1 ? ' is' : 's are'
      } currently in class / busy`;
    } else {
      statusHeadline = 'No members currently online with free period';
    }
  }

  return {
    isWithinScheduledHours,
    statusHeadline,
    periodLabel,
    formattedDateTime: currentInfo.formattedDateTime,
    currentDay: currentInfo.currentDay,
    currentSlot: currentInfo.currentSlot,
    totalMembers: uniqueMemberIds.length,
    freeCount: isWithinScheduledHours && activeCell ? activeCell.freeCount : 0,
    busyCount: isWithinScheduledHours && activeCell ? activeCell.busyCount : 0,
    awayCount: isWithinScheduledHours && activeCell ? activeCell.awayCount : uniqueMemberIds.length,
    freeMembers,
    busyMembers,
    awayMembers,
    allMembers: evaluated,
    matrix,
    days: DAYS_OF_WEEK,
    slots: GROUP_PERIOD_SLOTS
  };
};

function uniqueManagerOrPlural(count: number): string {
  return count === 1 ? '' : 's';
}
