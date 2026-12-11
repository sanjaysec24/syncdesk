import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { FacultyOnboardingStep, FacultyTimetableRecord, User } from '../types';
import { facultyTimetableService } from './facultyTimetableService';
import {
  getRouteForOnboardingStep,
  mapCanonicalToFacultyStep,
  reconcileUserOnboardingState,
  resolveOnboardingStep
} from '../utils/onboardingProgress';

export interface FacultyOnboardingResolution {
  user: User;
  timetableRecord: FacultyTimetableRecord | null;
  step: FacultyOnboardingStep;
  route: string;
}

const stripUndefinedFields = <T extends Record<string, any>>(obj: T): Partial<T> => {
  const cleaned: Record<string, any> = {};
  Object.entries(obj).forEach(([key, value]) => {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  });
  return cleaned as Partial<T>;
};

export const getRouteForFacultyStep = (step: FacultyOnboardingStep): string => {
  switch (step) {
    case 'VERIFY_EMAIL':
      return '/verify-email';
    case 'PROFILE_COMPLETE':
      return '/profile/complete';
    case 'TIMETABLE':
      return '/faculty/timetable';
    case 'AVAILABLE_DESKS':
      return '/faculty/desks';
    case 'DASHBOARD':
      return '/faculty';
  }
};

export const resolveFacultyOnboardingStep = (
  user: User,
  firebaseEmailVerified: boolean,
  timetableRecord?: FacultyTimetableRecord | null
): FacultyOnboardingStep => {
  const canonical = resolveOnboardingStep(user, firebaseEmailVerified, {
    facultyTimetableRecord: timetableRecord
  });
  return mapCanonicalToFacultyStep(canonical);
};

export const facultyOnboardingService = {
  stripUndefinedFields,

  async persistFacultyFields(uid: string, fields: Partial<User>): Promise<void> {
    const activeUid = auth.currentUser?.uid;
    if (!activeUid || activeUid !== uid) {
      throw new Error('Authentication mismatch: Cannot update onboarding state for another user.');
    }

    const payload = stripUndefinedFields({
      ...fields,
      updatedAt: new Date().toISOString()
    });

    await setDoc(doc(db, 'users', uid), payload, { merge: true });
  },

  async loadFacultyProfileStrict(uid: string): Promise<User> {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      throw new Error('Faculty profile record was not found. Please contact support or sign in again.');
    }
    return snap.data() as User;
  },

  async syncAndResolveFacultyState(
    uid: string,
    seedUser?: User
  ): Promise<FacultyOnboardingResolution> {
    const activeUser = auth.currentUser;
    const isSameAuthUser = activeUser?.uid === uid;
    if (isSameAuthUser && activeUser && !activeUser.emailVerified) {
      await activeUser.reload().catch(() => {});
    }
    const firebaseEmailVerified = isSameAuthUser
      ? Boolean(activeUser?.emailVerified)
      : Boolean(seedUser?.emailVerified);

    const [userSnap, timetableRecord] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      facultyTimetableService.getFacultyTimetableStrict(uid)
    ]);

    let user: User;
    if (userSnap.exists()) {
      user = userSnap.data() as User;
    } else if (seedUser && seedUser.id === uid && seedUser.role === 'faculty') {
      user = seedUser;
    } else {
      throw new Error('Unable to load your saved Faculty onboarding profile.');
    }

    const resolution = reconcileUserOnboardingState(user, firebaseEmailVerified, {
      facultyTimetableRecord: timetableRecord
    });

    if (Object.keys(resolution.reconcilePatch).length > 0 && isSameAuthUser && activeUser) {
      try {
        if (resolution.reconcilePatch.emailVerified === true && activeUser.emailVerified) {
          await activeUser.getIdToken(true);
        }
        await setDoc(
          doc(db, 'users', uid),
          stripUndefinedFields({
            ...resolution.reconcilePatch,
            updatedAt: new Date().toISOString()
          }),
          { merge: true }
        );
      } catch (err) {
        console.warn('[FacultyOnboarding] Reconciliation write warning:', err);
      }
    }

    return {
      user: resolution.user,
      timetableRecord,
      step: resolution.facultyStep,
      route: getRouteForOnboardingStep('faculty', resolution.step)
    };
  }
};
