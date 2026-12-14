import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  DayOfWeek,
  DayTimetable,
  FacultyClassEntry,
  FacultyPeriodId,
  PeriodSlot,
  Role,
  User
} from '../types';
import { ACTIVE_WINDOW_MS, PresenceHeartbeatDoc } from './presenceService';
import { resolveUserDisplayName } from '../utils/userDisplayName';

export interface TimetableSlotMeta {
  id: FacultyPeriodId;
  label: string;
  timeRange: string;
  startMin: number;
  endMin: number;
}

export const TIMETABLE_DAYS: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

export const TIMETABLE_SLOTS: TimetableSlotMeta[] = [
  {
    id: 'P1',
    label: 'Slot 1',
    timeRange: '8:00 AM – 9:30 AM',
    startMin: 8 * 60,
    endMin: 9 * 60 + 30
  },
  {
    id: 'P2',
    label: 'Slot 2',
    timeRange: '9:45 AM – 11:15 AM',
    startMin: 9 * 60 + 45,
    endMin: 11 * 60 + 15
  },
  {
    id: 'P3',
    label: 'Slot 3',
    timeRange: '1:15 PM – 2:45 PM',
    startMin: 13 * 60 + 15,
    endMin: 14 * 60 + 45
  },
  {
    id: 'P4',
    label: 'Slot 4',
    timeRange: '3:00 PM – 4:30 PM',
    startMin: 15 * 60,
    endMin: 16 * 60 + 30
  }
];

export interface RawStudentClassEntry {
  id?: string;
  subCode?: string;
  subName?: string;
  facultyName?: string;
  days?: DayOfWeek[];
  slots?: string[];
}

export interface RawTimetableRecord {
  uid: string;
  role?: Role;
  weeklyOffDays?: DayOfWeek[];
  facultyClasses?: FacultyClassEntry[];
  facultyTimetableClasses?: FacultyClassEntry[];
  classes?: RawStudentClassEntry[];
  studentClasses?: RawStudentClassEntry[];
  schedule?: Partial<DayTimetable>;
  status?: string;
  updatedAt?: string;
}

export interface MemberAvailabilityRecord {
  uid: string;
  fallbackRole: Role;
  user: User | null;
  timetable: RawTimetableRecord | null;
  presence: PresenceHeartbeatDoc | null;
  userLoaded: boolean;
  timetableLoaded: boolean;
  presenceLoaded: boolean;
  userError: string | null;
  timetableError: string | null;
}

export interface EvaluatedMemberStatus {
  uid: string;
  name: string;
  role: Role;
  department: string;
  year?: string;
  designation?: string;
  avatar: string;
  liveUserStatus: User['status'];
  slotStatus: 'free' | 'busy' | 'unavailable';
  reason: string;
  hasTimetable: boolean;
}

export interface SlotAvailabilitySummary {
  freeCount: number;
  busyCount: number;
  unavailableCount: number;
  evaluatedCount: number;
  members: EvaluatedMemberStatus[];
}

export interface CurrentPeriodInfo {
  currentDay: DayOfWeek | null;
  currentSlot: TimetableSlotMeta | null;
  formattedDateTime: string;
  noActiveMessage: string;
}

const JS_DAY_TO_DAY_OF_WEEK: Record<number, DayOfWeek> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday'
};

export const getCurrentPeriodInfo = (now: Date = new Date()): CurrentPeriodInfo => {
  const currentDay = JS_DAY_TO_DAY_OF_WEEK[now.getDay()] || null;
  const minutes = now.getHours() * 60 + now.getMinutes();

  const currentSlot = currentDay
    ? TIMETABLE_SLOTS.find(slot => minutes >= slot.startMin && minutes < slot.endMin) || null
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

  const noActiveMessage = !currentDay
    ? 'No active period (Sunday)'
    : 'No active period';

  return {
    currentDay,
    currentSlot,
    formattedDateTime: `${formattedDate} • ${formattedTime}`,
    noActiveMessage
  };
};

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

const formatLiveStatusLabel = (status: User['status']): string => {
  switch (status) {
    case 'busy':
      return 'Status: Busy';
    case 'in-class':
      return 'Status: In Class';
    case 'in-lab':
      return 'Status: In Lab';
    case 'offline':
      return 'Status: Offline';
    default:
      return 'Status: Free';
  }
};

const extractTimetableConflict = (
  record: MemberAvailabilityRecord,
  day: DayOfWeek,
  slot: TimetableSlotMeta
): { hasTimetable: boolean; busyReason: string | null } => {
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

  const hasAnyScheduleData =
    Boolean(tt) ||
    offDays.length > 0 ||
    facultyClasses.length > 0 ||
    studentClasses.length > 0 ||
    Boolean(user?.timetableCompleted || user?.timetableSubmitted);

  if (offDays.includes(day)) {
    return { hasTimetable: true, busyReason: 'Weekly Off Day' };
  }

  const facultyConflict = facultyClasses.find(
    entry => entry.day === day && (entry.periodId === slot.id || entry.slotId === slot.id)
  );
  if (facultyConflict) {
    const label = [facultyConflict.subCode, facultyConflict.subName].filter(Boolean).join(' · ');
    return { hasTimetable: true, busyReason: label || 'Scheduled Class' };
  }

  const studentConflict = studentClasses.find(
    entry =>
      Array.isArray(entry.days) &&
      entry.days.includes(day) &&
      Array.isArray(entry.slots) &&
      entry.slots.includes(slot.id)
  );
  if (studentConflict) {
    const label = [studentConflict.subCode, studentConflict.subName].filter(Boolean).join(' · ');
    return { hasTimetable: true, busyReason: label || 'Scheduled Class' };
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
      return { hasTimetable: true, busyReason: label || 'Scheduled Class' };
    }
  }

  return { hasTimetable: hasAnyScheduleData, busyReason: null };
};

const evaluateLivePresenceAndStatus = (
  record: MemberAvailabilityRecord,
  nowMs: number
): string | null => {
  const presence = record.presence;
  if (presence) {
    const isStale =
      typeof presence.lastActiveAt === 'number' &&
      Number.isFinite(presence.lastActiveAt) &&
      nowMs - presence.lastActiveAt > ACTIVE_WINDOW_MS;
    if (presence.active === false || isStale) {
      return 'Offline / Inactive';
    }
  }

  const status = record.user?.status;
  if (status && status !== 'free') {
    return formatLiveStatusLabel(status);
  }

  return null;
};

export const evaluateMemberForSlot = (
  record: MemberAvailabilityRecord,
  day: DayOfWeek,
  slot: TimetableSlotMeta,
  currentInfo: CurrentPeriodInfo,
  nowMs: number = Date.now()
): EvaluatedMemberStatus => {
  const user = record.user;
  const role: Role = user?.role || record.fallbackRole || 'student';

  if (!user && !record.timetable) {
    return {
      uid: record.uid,
      name: 'User',
      role,
      department: '',
      avatar: '',
      liveUserStatus: 'offline',
      slotStatus: 'unavailable',
      reason: record.userError || record.timetableError || 'Availability data unavailable',
      hasTimetable: false
    };
  }

  const { hasTimetable, busyReason: scheduleBusyReason } = extractTimetableConflict(record, day, slot);
  const isCurrentActiveCell =
    currentInfo.currentDay === day && currentInfo.currentSlot?.id === slot.id;

  let slotStatus: 'free' | 'busy' = 'free';
  let reason = hasTimetable ? 'No class scheduled' : 'No timetable submitted';

  if (scheduleBusyReason) {
    slotStatus = 'busy';
    reason = scheduleBusyReason;
  } else if (isCurrentActiveCell) {
    const liveBusyReason = evaluateLivePresenceAndStatus(record, nowMs);
    if (liveBusyReason) {
      slotStatus = 'busy';
      reason = liveBusyReason;
    } else if (!hasTimetable) {
      reason = 'Available (Live Status: Free)';
    }
  }

  return {
    uid: record.uid,
    name: resolveUserDisplayName(user, 'User'),
    role,
    department: user?.department || '',
    year: user?.year,
    designation: user?.designation,
    avatar: user?.avatar || '',
    liveUserStatus: user?.status || 'free',
    slotStatus,
    reason,
    hasTimetable
  };
};

export const computeSlotAvailability = (
  records: MemberAvailabilityRecord[],
  day: DayOfWeek,
  slot: TimetableSlotMeta,
  currentInfo: CurrentPeriodInfo,
  nowMs: number = Date.now()
): SlotAvailabilitySummary => {
  let freeCount = 0;
  let busyCount = 0;
  let unavailableCount = 0;

  const members = records.map(record => {
    const evaluated = evaluateMemberForSlot(record, day, slot, currentInfo, nowMs);
    if (evaluated.slotStatus === 'free') freeCount += 1;
    else if (evaluated.slotStatus === 'busy') busyCount += 1;
    else unavailableCount += 1;
    return evaluated;
  });

  return {
    freeCount,
    busyCount,
    unavailableCount,
    evaluatedCount: freeCount + busyCount,
    members
  };
};

export const computeCurrentLiveAvailability = (
  records: MemberAvailabilityRecord[],
  currentInfo: CurrentPeriodInfo,
  nowMs: number = Date.now()
): SlotAvailabilitySummary => {
  if (currentInfo.currentDay && currentInfo.currentSlot) {
    return computeSlotAvailability(
      records,
      currentInfo.currentDay,
      currentInfo.currentSlot,
      currentInfo,
      nowMs
    );
  }

  let freeCount = 0;
  let busyCount = 0;
  let unavailableCount = 0;

  const members: EvaluatedMemberStatus[] = records.map(record => {
    const user = record.user;
    const role: Role = user?.role || record.fallbackRole || 'student';

    if (!user && !record.timetable) {
      unavailableCount += 1;
      return {
        uid: record.uid,
        name: 'User',
        role,
        department: '',
        avatar: '',
        liveUserStatus: 'offline',
        slotStatus: 'unavailable',
        reason: record.userError || record.timetableError || 'Availability data unavailable',
        hasTimetable: false
      };
    }

    const offDays = Array.isArray(record.timetable?.weeklyOffDays)
      ? record.timetable.weeklyOffDays
      : Array.isArray(user?.weeklyOffDays)
      ? user.weeklyOffDays
      : [];

    let slotStatus: 'free' | 'busy' = 'free';
    let reason = 'Available';

    if (currentInfo.currentDay && offDays.includes(currentInfo.currentDay)) {
      slotStatus = 'busy';
      reason = 'Weekly Off Day';
    } else {
      const liveBusyReason = evaluateLivePresenceAndStatus(record, nowMs);
      if (liveBusyReason) {
        slotStatus = 'busy';
        reason = liveBusyReason;
      }
    }

    if (slotStatus === 'free') freeCount += 1;
    else busyCount += 1;

    return {
      uid: record.uid,
      name: resolveUserDisplayName(user, 'User'),
      role,
      department: user?.department || '',
      year: user?.year,
      designation: user?.designation,
      avatar: user?.avatar || '',
      liveUserStatus: user?.status || 'free',
      slotStatus,
      reason,
      hasTimetable: Boolean(record.timetable || user?.timetableCompleted)
    };
  });

  return {
    freeCount,
    busyCount,
    unavailableCount,
    evaluatedCount: freeCount + busyCount,
    members
  };
};

export interface DeskAvailabilitySubscriptionOptions {
  viewerUid: string;
  canReadAllPresence: boolean;
}

export const availabilityService = {
  subscribeToDeskMembersAvailability(
    memberEntries: Array<{ uid: string; role: Role }>,
    options: DeskAvailabilitySubscriptionOptions,
    onData: (state: {
      records: MemberAvailabilityRecord[];
      loading: boolean;
      error: string;
    }) => void
  ): () => void {
    if (memberEntries.length === 0) {
      onData({ records: [], loading: false, error: '' });
      return () => {};
    }

    const recordMap = new Map<string, MemberAvailabilityRecord>();
    memberEntries.forEach(entry => {
      recordMap.set(entry.uid, {
        uid: entry.uid,
        fallbackRole: entry.role,
        user: null,
        timetable: null,
        presence: null,
        userLoaded: false,
        timetableLoaded: false,
        presenceLoaded: !(options.canReadAllPresence || entry.uid === options.viewerUid),
        userError: null,
        timetableError: null
      });
    });

    const emitState = () => {
      const records = Array.from(recordMap.values());
      const loading = records.some(r => !r.userLoaded || !r.timetableLoaded);
      const allUsersFailed =
        !loading &&
        records.length > 0 &&
        records.every(r => Boolean(r.userError) && !r.user && !r.timetable);
      const error = allUsersFailed
        ? records.find(r => r.userError)?.userError || 'Unable to load member availability data.'
        : '';

      onData({ records, loading, error });
    };

    const unsubscribers: Array<() => void> = [];

    memberEntries.forEach(entry => {
      const uid = entry.uid;

      const unsubUser = onSnapshot(
        doc(db, 'users', uid),
        snap => {
          const prev = recordMap.get(uid);
          if (!prev) return;
          recordMap.set(uid, {
            ...prev,
            user: snap.exists() ? ({ id: snap.id, ...snap.data() } as User) : null,
            userLoaded: true,
            userError: null
          });
          emitState();
        },
        err => {
          const prev = recordMap.get(uid);
          if (!prev) return;
          recordMap.set(uid, {
            ...prev,
            user: null,
            userLoaded: true,
            userError: err?.message || 'Unable to read member profile.'
          });
          emitState();
        }
      );
      unsubscribers.push(unsubUser);

      const unsubTimetable = onSnapshot(
        doc(db, 'timetables', uid),
        snap => {
          const prev = recordMap.get(uid);
          if (!prev) return;
          recordMap.set(uid, {
            ...prev,
            timetable: snap.exists() ? ({ uid, ...snap.data() } as RawTimetableRecord) : null,
            timetableLoaded: true,
            timetableError: null
          });
          emitState();
        },
        err => {
          const prev = recordMap.get(uid);
          if (!prev) return;
          recordMap.set(uid, {
            ...prev,
            timetable: null,
            timetableLoaded: true,
            timetableError: err?.message || 'Unable to read member timetable.'
          });
          emitState();
        }
      );
      unsubscribers.push(unsubTimetable);

      if (options.canReadAllPresence || uid === options.viewerUid) {
        const unsubPresence = onSnapshot(
          doc(db, 'presence', uid),
          snap => {
            const prev = recordMap.get(uid);
            if (!prev) return;
            recordMap.set(uid, {
              ...prev,
              presence: snap.exists() ? (snap.data() as PresenceHeartbeatDoc) : null,
              presenceLoaded: true
            });
            emitState();
          },
          () => {
            const prev = recordMap.get(uid);
            if (!prev) return;
            recordMap.set(uid, {
              ...prev,
              presence: null,
              presenceLoaded: true
            });
            emitState();
          }
        );
        unsubscribers.push(unsubPresence);
      }
    });

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  },

  async calculateDeskAvailability(
    deskMemberUids: string[],
    day: DayOfWeek,
    slotId: FacultyPeriodId
  ): Promise<SlotAvailabilitySummary> {
    const slot = TIMETABLE_SLOTS.find(s => s.id === slotId) || TIMETABLE_SLOTS[0];
    const currentInfo = getCurrentPeriodInfo();

    const records: MemberAvailabilityRecord[] = await Promise.all(
      deskMemberUids.map(async uid => {
        try {
          const [userSnap, ttSnap] = await Promise.all([
            getDoc(doc(db, 'users', uid)),
            getDoc(doc(db, 'timetables', uid))
          ]);
          return {
            uid,
            fallbackRole: 'student' as Role,
            user: userSnap.exists() ? ({ id: userSnap.id, ...userSnap.data() } as User) : null,
            timetable: ttSnap.exists() ? ({ uid, ...ttSnap.data() } as RawTimetableRecord) : null,
            presence: null,
            userLoaded: true,
            timetableLoaded: true,
            presenceLoaded: true,
            userError: null,
            timetableError: null
          };
        } catch (err: any) {
          return {
            uid,
            fallbackRole: 'student' as Role,
            user: null,
            timetable: null,
            presence: null,
            userLoaded: true,
            timetableLoaded: true,
            presenceLoaded: true,
            userError: err?.message || 'Unable to load availability.',
            timetableError: null
          };
        }
      })
    );

    return computeSlotAvailability(records, day, slot, currentInfo, Date.now());
  }
};
