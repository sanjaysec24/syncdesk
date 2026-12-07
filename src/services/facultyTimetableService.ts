import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { DayOfWeek, FacultyClassEntry, FacultyPeriodId, FacultyTimetableRecord } from '../types';

export const FACULTY_PERIODS: Array<{
  id: FacultyPeriodId;
  name: string;
  startTime: string;
  endTime: string;
  timeRange: string;
}> = [
  { id: 'P1', name: 'P1', startTime: '08:00 AM', endTime: '09:30 AM', timeRange: '08:00 AM – 09:30 AM' },
  { id: 'P2', name: 'P2', startTime: '09:45 AM', endTime: '11:15 AM', timeRange: '09:45 AM – 11:15 AM' },
  { id: 'P3', name: 'P3', startTime: '01:15 PM', endTime: '02:45 PM', timeRange: '01:15 PM – 02:45 PM' },
  { id: 'P4', name: 'P4', startTime: '03:00 PM', endTime: '04:30 PM', timeRange: '03:00 PM – 04:30 PM' }
];

const normalizeEntry = (raw: any, uid: string): FacultyClassEntry => {
  const periodId = (raw.periodId || raw.slotId || 'P1') as FacultyPeriodId;
  const periodMeta = FACULTY_PERIODS.find(p => p.id === periodId) || FACULTY_PERIODS[0];
  const now = new Date().toISOString();

  return {
    id: String(raw.id || `fc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    facultyUid: raw.facultyUid || uid,
    subCode: String(raw.subCode || '').trim().toUpperCase(),
    subName: String(raw.subName || '').trim(),
    day: raw.day as DayOfWeek,
    periodId,
    slotId: periodId,
    startTime: raw.startTime || periodMeta.startTime,
    endTime: raw.endTime || periodMeta.endTime,
    slotTag: String(raw.slotTag || '').trim(),
    studentStrength: Number(raw.studentStrength) || 0,
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || now
  };
};

export const facultyTimetableService = {
  async getFacultyTimetableStrict(uid: string): Promise<FacultyTimetableRecord | null> {
    if (!uid) return null;
    const snap = await getDoc(doc(db, 'timetables', uid));
    if (!snap.exists()) return null;

    const data = snap.data();
    const rawClasses = Array.isArray(data.facultyClasses)
      ? data.facultyClasses
      : Array.isArray(data.facultyTimetableClasses)
      ? data.facultyTimetableClasses
      : [];

    const normalizedClasses = rawClasses.map((entry: any) => normalizeEntry(entry, uid));

    return {
      uid: data.uid || uid,
      role: 'faculty',
      weeklyOffDays: Array.isArray(data.weeklyOffDays) ? (data.weeklyOffDays as DayOfWeek[]) : [],
      facultyClasses: normalizedClasses,
      status: data.status === 'FINALIZED' || data.status === 'LOCKED' ? 'FINALIZED' : 'DRAFT',
      createdAt: data.createdAt || new Date().toISOString(),
      updatedAt: data.updatedAt || new Date().toISOString(),
      ...(data.finalizedAt ? { finalizedAt: data.finalizedAt } : {})
    };
  },

  async getFacultyTimetable(uid: string): Promise<FacultyTimetableRecord | null> {
    if (!uid) return null;
    try {
      return await this.getFacultyTimetableStrict(uid);
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] getFacultyTimetable failed:', {
        path: `timetables/${uid}`,
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      return null;
    }
  },

  async saveFacultyTimetable(
    uid: string,
    weeklyOffDays: DayOfWeek[],
    classes: FacultyClassEntry[],
    status: 'DRAFT' | 'FINALIZED'
  ): Promise<FacultyTimetableRecord> {
    const activeUid = auth.currentUser?.uid;
    if (!activeUid || activeUid !== uid) {
      throw new Error('Authentication mismatch: You can only save your own faculty timetable.');
    }

    const now = new Date().toISOString();
    const existing = await this.getFacultyTimetable(uid);
    const normalizedClasses = classes.map(entry => ({
      ...normalizeEntry(entry, uid),
      facultyUid: uid,
      updatedAt: now
    }));

    const payload: FacultyTimetableRecord = {
      uid,
      role: 'faculty',
      weeklyOffDays,
      facultyClasses: normalizedClasses,
      status,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      ...(status === 'FINALIZED' ? { finalizedAt: now } : {})
    };

    await setDoc(doc(db, 'timetables', uid), payload, { merge: true });
    return payload;
  }
};
