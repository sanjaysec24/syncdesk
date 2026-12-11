import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { DayTimetable } from '../types';
import { StudentTimetableRecord } from '../utils/onboardingProgress';

export const timetableService = {
  async getTimetableRecordStrict(uid: string): Promise<StudentTimetableRecord | null> {
    if (!uid) return null;
    const snap = await getDoc(doc(db, 'timetables', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: data?.uid || uid,
      schedule: (data?.schedule as DayTimetable) || null,
      status: data?.status,
      updatedAt: data?.updatedAt
    };
  },

  async getTimetable(uid: string): Promise<DayTimetable | null> {
    try {
      const snap = await getDoc(doc(db, 'timetables', uid));
      if (!snap.exists()) return null;
      const data = snap.data();
      return (data?.schedule as DayTimetable) || null;
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] getTimetable failed:', {
        path: `timetables/${uid}`,
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      return null;
    }
  },

  async saveTimetable(uid: string, schedule: DayTimetable, status: 'DRAFT' | 'FINALIZED' = 'FINALIZED'): Promise<void> {
    try {
      await setDoc(doc(db, 'timetables', uid), {
        uid,
        schedule,
        status,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] saveTimetable failed:', {
        path: `timetables/${uid}`,
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      throw err;
    }
  },

  async lockTimetable(uid: string): Promise<void> {
    try {
      await updateDoc(doc(db, 'timetables', uid), {
        status: 'LOCKED',
        lockedAt: new Date().toISOString()
      });
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] lockTimetable failed:', {
        path: `timetables/${uid}`,
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      throw err;
    }
  }
};
