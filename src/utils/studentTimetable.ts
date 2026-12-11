import { DayOfWeek, DayTimetable, PeriodSlot } from '../types';

export type StudentPeriodId = 'P1' | 'P2' | 'P3' | 'P4';

export type DayPeriodsMap = Partial<Record<DayOfWeek, StudentPeriodId[]>>;

export interface StudentPeriodMeta {
  id: StudentPeriodId;
  periodNumber: 1 | 2 | 3 | 4;
  name: string;
  timeRange: string;
  compactTime: string;
}

export interface StudentSubjectAssignment {
  id: string;
  subCode: string;
  subName: string;
  facultyName: string;
  dayPeriods: DayPeriodsMap;
}

export const STUDENT_DAYS: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

export const STUDENT_PERIODS: StudentPeriodMeta[] = [
  { id: 'P1', periodNumber: 1, name: 'P1', timeRange: '8:00 AM – 9:30 AM', compactTime: '8:00–9:30' },
  { id: 'P2', periodNumber: 2, name: 'P2', timeRange: '9:45 AM – 11:15 AM', compactTime: '9:45–11:15' },
  { id: 'P3', periodNumber: 3, name: 'P3', timeRange: '1:15 PM – 2:45 PM', compactTime: '1:15–2:45' },
  { id: 'P4', periodNumber: 4, name: 'P4', timeRange: '3:00 PM – 4:30 PM', compactTime: '3:00–4:30' }
];

const PERIOD_ORDER: Record<StudentPeriodId, number> = { P1: 1, P2: 2, P3: 3, P4: 4 };

export function sortPeriodIds(periods: StudentPeriodId[]): StudentPeriodId[] {
  return Array.from(new Set(periods)).sort((a, b) => PERIOD_ORDER[a] - PERIOD_ORDER[b]);
}

export function normalizeDayPeriods(dayPeriods: DayPeriodsMap): DayPeriodsMap {
  const normalized: DayPeriodsMap = {};
  for (const day of STUDENT_DAYS) {
    const list = dayPeriods[day];
    if (Array.isArray(list) && list.length > 0) {
      normalized[day] = sortPeriodIds(list);
    }
  }
  return normalized;
}

export function getSelectedDaysFromMap(dayPeriods: DayPeriodsMap): DayOfWeek[] {
  return STUDENT_DAYS.filter(day => Array.isArray(dayPeriods[day]) && dayPeriods[day]!.length > 0);
}

export function countScheduledSlots(assignments: StudentSubjectAssignment[]): number {
  let count = 0;
  for (const item of assignments) {
    for (const day of STUDENT_DAYS) {
      count += item.dayPeriods[day]?.length || 0;
    }
  }
  return count;
}

export function countFreeSlots(assignments: StudentSubjectAssignment[]): number {
  return Math.max(0, STUDENT_DAYS.length * STUDENT_PERIODS.length - countScheduledSlots(assignments));
}

export function findAssignmentForSlot(
  assignments: StudentSubjectAssignment[],
  day: DayOfWeek,
  periodId: StudentPeriodId,
  ignoreAssignmentId?: string
): StudentSubjectAssignment | null {
  for (const item of assignments) {
    if (ignoreAssignmentId && item.id === ignoreAssignmentId) continue;
    if (item.dayPeriods[day]?.includes(periodId)) {
      return item;
    }
  }
  return null;
}

export interface UpsertAssignmentInput {
  assignments: StudentSubjectAssignment[];
  subCode: string;
  subName: string;
  facultyName: string;
  selectedDays: DayOfWeek[];
  dayPeriods: DayPeriodsMap;
  editingId?: string | null;
  fallbackFacultyName?: string;
}

export type UpsertAssignmentResult =
  | { ok: true; assignments: StudentSubjectAssignment[]; action: 'added' | 'merged' | 'updated'; slotCount: number }
  | { ok: false; error: string };

export function upsertSubjectAssignment(input: UpsertAssignmentInput): UpsertAssignmentResult {
  const cleanCode = input.subCode.trim().toUpperCase();
  const cleanName = input.subName.trim();
  const cleanFaculty = input.facultyName.trim() || input.fallbackFacultyName?.trim() || 'Faculty';

  if (!cleanCode || !cleanName) {
    return { ok: false, error: 'Please provide both Subject Code and Subject Name.' };
  }

  if (input.selectedDays.length === 0) {
    return { ok: false, error: 'Please select at least one day for this subject.' };
  }

  const nextDayPeriods: DayPeriodsMap = {};
  let totalSlots = 0;

  for (const day of STUDENT_DAYS) {
    if (!input.selectedDays.includes(day)) continue;
    const rawPeriods = input.dayPeriods[day] || [];
    if (rawPeriods.length === 0) {
      return { ok: false, error: `Please select at least one period for ${day}.` };
    }
    const sorted = sortPeriodIds(rawPeriods);
    nextDayPeriods[day] = sorted;
    totalSlots += sorted.length;
  }

  if (totalSlots === 0) {
    return { ok: false, error: 'Please select at least one day and period slot.' };
  }

  // Conflict check across all existing subjects (except the one currently being edited)
  for (const day of STUDENT_DAYS) {
    const periods = nextDayPeriods[day];
    if (!periods) continue;

    for (const periodId of periods) {
      const conflict = findAssignmentForSlot(
        input.assignments,
        day,
        periodId,
        input.editingId || undefined
      );
      if (conflict) {
        const isSameSubject =
          conflict.subCode.toUpperCase() === cleanCode &&
          conflict.subName.toLowerCase() === cleanName.toLowerCase();
        if (isSameSubject) {
          return {
            ok: false,
            error: `Schedule conflict: ${cleanCode} (${cleanName}) is already assigned to ${day} ${periodId}.`
          };
        }
        return {
          ok: false,
          error: `Schedule conflict: ${day} ${periodId} is already occupied by ${conflict.subCode} (${conflict.subName}).`
        };
      }
    }
  }

  if (input.editingId) {
    const exists = input.assignments.some(a => a.id === input.editingId);
    if (!exists) {
      return { ok: false, error: 'The subject being edited could not be found.' };
    }
    return {
      ok: true,
      action: 'updated',
      slotCount: totalSlots,
      assignments: input.assignments.map(a =>
        a.id === input.editingId
          ? {
              ...a,
              subCode: cleanCode,
              subName: cleanName,
              facultyName: cleanFaculty,
              dayPeriods: nextDayPeriods
            }
          : a
      )
    };
  }

  // If the same subject (code + name) already exists with non-conflicting slots, link them cleanly
  const matchingExisting = input.assignments.find(
    a =>
      a.subCode.toUpperCase() === cleanCode &&
      a.subName.toLowerCase() === cleanName.toLowerCase()
  );

  if (matchingExisting) {
    const mergedDayPeriods: DayPeriodsMap = { ...matchingExisting.dayPeriods };
    for (const day of STUDENT_DAYS) {
      const incoming = nextDayPeriods[day];
      if (!incoming) continue;
      mergedDayPeriods[day] = sortPeriodIds([...(mergedDayPeriods[day] || []), ...incoming]);
    }

    return {
      ok: true,
      action: 'merged',
      slotCount: totalSlots,
      assignments: input.assignments.map(a =>
        a.id === matchingExisting.id
          ? {
              ...a,
              facultyName: cleanFaculty,
              dayPeriods: normalizeDayPeriods(mergedDayPeriods)
            }
          : a
      )
    };
  }

  const newAssignment: StudentSubjectAssignment = {
    id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    subCode: cleanCode,
    subName: cleanName,
    facultyName: cleanFaculty,
    dayPeriods: nextDayPeriods
  };

  return {
    ok: true,
    action: 'added',
    slotCount: totalSlots,
    assignments: [...input.assignments, newAssignment]
  };
}

export function removeIndividualSlotFromAssignments(
  assignments: StudentSubjectAssignment[],
  assignmentId: string,
  day: DayOfWeek,
  periodId: StudentPeriodId
): StudentSubjectAssignment[] {
  const next: StudentSubjectAssignment[] = [];

  for (const item of assignments) {
    if (item.id !== assignmentId) {
      next.push(item);
      continue;
    }

    const remainingForDay = (item.dayPeriods[day] || []).filter(p => p !== periodId);
    const updatedDayPeriods: DayPeriodsMap = { ...item.dayPeriods };
    if (remainingForDay.length > 0) {
      updatedDayPeriods[day] = remainingForDay;
    } else {
      delete updatedDayPeriods[day];
    }

    const normalized = normalizeDayPeriods(updatedDayPeriods);
    if (Object.keys(normalized).length > 0) {
      next.push({ ...item, dayPeriods: normalized });
    }
  }

  return next;
}

export function buildStudentDayTimetable(assignments: StudentSubjectAssignment[]): DayTimetable {
  const schedule: DayTimetable = {
    Monday: [],
    Tuesday: [],
    Wednesday: [],
    Thursday: [],
    Friday: [],
    Saturday: []
  };

  for (const day of STUDENT_DAYS) {
    schedule[day] = STUDENT_PERIODS.map((period): PeriodSlot => {
      const assigned = findAssignmentForSlot(assignments, day, period.id);
      if (assigned) {
        return {
          periodNumber: period.periodNumber,
          timeRange: period.timeRange,
          title: assigned.subName,
          code: assigned.subCode,
          type: 'lecture',
          facultyName: assigned.facultyName
        };
      }
      return {
        periodNumber: period.periodNumber,
        timeRange: period.timeRange,
        title: 'Free Slot',
        type: 'free'
      };
    });
  }

  return schedule;
}

export function recoverAssignmentsFromDayTimetable(
  schedule: DayTimetable | null | undefined,
  fallbackFacultyName: string = 'Faculty'
): StudentSubjectAssignment[] {
  if (!schedule || typeof schedule !== 'object') return [];

  const recovered: StudentSubjectAssignment[] = [];

  for (const day of STUDENT_DAYS) {
    const slots = schedule[day] || [];
    for (const slot of slots) {
      if (!slot || slot.type === 'free' || !slot.title || slot.title === 'Free Slot') continue;

      const periodId = (`P${slot.periodNumber}`) as StudentPeriodId;
      if (!PERIOD_ORDER[periodId]) continue;

      const code = (slot.code || slot.title.slice(0, 7)).trim().toUpperCase();
      const title = slot.title.trim();
      const faculty = (slot.facultyName || fallbackFacultyName).trim();

      const existing = recovered.find(
        item => item.subCode === code && item.subName.toLowerCase() === title.toLowerCase()
      );

      if (existing) {
        existing.dayPeriods[day] = sortPeriodIds([...(existing.dayPeriods[day] || []), periodId]);
      } else {
        recovered.push({
          id: `cls-${day.slice(0, 3)}-${periodId}-${recovered.length + 1}`,
          subCode: code,
          subName: title,
          facultyName: faculty,
          dayPeriods: { [day]: [periodId] }
        });
      }
    }
  }

  return recovered.map(item => ({
    ...item,
    dayPeriods: normalizeDayPeriods(item.dayPeriods)
  }));
}
