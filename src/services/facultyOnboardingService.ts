import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { FacultyOnboardingStep, FacultyTimetableRecord, User } from '../types';
import { facultyTimetableService } from './facultyTimetableService';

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
  // State A: Email not verified (Firebase Auth is authoritative when active)
  const isVerified = firebaseEmailVerified || user.emailVerified === true;
  if (!firebaseEmailVerified || !isVerified) {
    return 'VERIFY_EMAIL';
  }

  // State B: Email verified, Faculty profile incomplete
  const hasRequiredProfile =
    user.profileCompleted === true &&
    Boolean(user.name?.trim()) &&
    Boolean(user.department?.trim());
  if (!hasRequiredProfile) {
    return 'PROFILE_COMPLETE';
  }

  // State C: Profile complete, Faculty timetable not finalized
  const isTimetableFinalized = timetableRecord
    ? timetableRecord.status === 'FINALIZED'
    : user.timetableCompleted === true && user.timetableStatus === 'FINALIZED';
  if (!isTimetableFinalized) {
    return 'TIMETABLE';
  }

  // State D: Timetable finalized, Desk discovery not yet completed or skipped
  const isDeskStageDone =
    user.onboardingCompleted === true ||
    user.deskDiscoveryCompleted === true ||
    user.deskDiscoverySkipped === true;
  if (!isDeskStageDone) {
    return 'AVAILABLE_DESKS';
  }

  // State E & F: Onboarding completed (joined desk or skipped)
  return 'DASHBOARD';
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
    const firebaseEmailVerified = activeUser?.uid === uid ? Boolean(activeUser.emailVerified) : Boolean(seedUser?.emailVerified);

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

    // Reconcile verified email or finalized timetable flags if out of sync in /users/{uid}
    const reconcilePatch: Partial<User> = {};
    if (firebaseEmailVerified && user.emailVerified !== true) {
      reconcilePatch.emailVerified = true;
    }
    if (timetableRecord?.status === 'FINALIZED' && (!user.timetableCompleted || user.timetableStatus !== 'FINALIZED')) {
      reconcilePatch.timetableCompleted = true;
      reconcilePatch.timetableSubmitted = true;
      reconcilePatch.timetableStatus = 'FINALIZED';
      reconcilePatch.weeklyOffDays = timetableRecord.weeklyOffDays;
      reconcilePatch.facultyTimetableClasses = timetableRecord.facultyClasses;
    } else if (timetableRecord && timetableRecord.status === 'DRAFT' && !user.timetableCompleted) {
      reconcilePatch.timetableStatus = 'DRAFT';
      reconcilePatch.weeklyOffDays = timetableRecord.weeklyOffDays;
      reconcilePatch.facultyTimetableClasses = timetableRecord.facultyClasses;
    }

    const mergedUser: User = {
      ...user,
      ...reconcilePatch,
      ...(firebaseEmailVerified ? { emailVerified: true } : {})
    };

    const step = resolveFacultyOnboardingStep(mergedUser, firebaseEmailVerified, timetableRecord);
    const route = getRouteForFacultyStep(step);
    const canonicalStep =
      step === 'VERIFY_EMAIL'
        ? 'email_verification'
        : step === 'PROFILE_COMPLETE'
        ? 'profile_completion'
        : step === 'TIMETABLE'
        ? 'timetable_setup'
        : step === 'AVAILABLE_DESKS'
        ? 'desk_discovery'
        : 'completed';

    if (mergedUser.currentOnboardingStep !== step) {
      reconcilePatch.currentOnboardingStep = step;
      mergedUser.currentOnboardingStep = step;
    }
    if (mergedUser.onboardingStep !== canonicalStep) {
      reconcilePatch.onboardingStep = canonicalStep;
      mergedUser.onboardingStep = canonicalStep;
    }
    if (step === 'DASHBOARD' && mergedUser.onboardingCompleted !== true) {
      reconcilePatch.onboardingCompleted = true;
      mergedUser.onboardingCompleted = true;
    }

    if (Object.keys(reconcilePatch).length > 0 && activeUser?.uid === uid) {
      try {
        if (reconcilePatch.emailVerified === true && activeUser.emailVerified) {
          await activeUser.getIdToken(true);
        }
        await setDoc(
          doc(db, 'users', uid),
          stripUndefinedFields({
            ...reconcilePatch,
            updatedAt: new Date().toISOString()
          }),
          { merge: true }
        );
      } catch (err) {
        console.warn('[FacultyOnboarding] Reconciliation write warning:', err);
      }
    }

    return {
      user: mergedUser,
      timetableRecord,
      step,
      route
    };
  }
};
