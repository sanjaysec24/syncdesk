import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { User } from '../types';
import { facultyTimetableService } from './facultyTimetableService';
import { timetableService } from './timetableService';
import {
  OnboardingResolutionResult,
  reconcileUserOnboardingState
} from '../utils/onboardingProgress';

const stripUndefined = <T extends Record<string, any>>(obj: T): Partial<T> => {
  const cleaned: Record<string, any> = {};
  Object.entries(obj).forEach(([key, value]) => {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  });
  return cleaned as Partial<T>;
};

const inFlightSyncByUid = new Map<string, Promise<OnboardingResolutionResult>>();

export const onboardingService = {
  async syncAndResolveUserOnboarding(
    uid: string,
    seedUser?: User,
    options?: { throwOnReconcileError?: boolean }
  ): Promise<OnboardingResolutionResult> {
    if (!options?.throwOnReconcileError) {
      const existing = inFlightSyncByUid.get(uid);
      if (existing) {
        return existing;
      }
    }

    const task = (async (): Promise<OnboardingResolutionResult> => {
      const activeUser = auth.currentUser;
      const isSameAuthUser = activeUser?.uid === uid;
      if (isSameAuthUser && activeUser && !activeUser.emailVerified) {
        await activeUser.reload().catch(() => {});
      }

      const firebaseEmailVerified = isSameAuthUser
        ? Boolean(activeUser?.emailVerified)
        : Boolean(seedUser?.emailVerified);

      const userSnap = await getDoc(doc(db, 'users', uid));

      let user: User;
      if (userSnap.exists()) {
        user = userSnap.data() as User;
      } else if (seedUser && seedUser.id === uid && (seedUser.role === 'student' || seedUser.role === 'faculty')) {
        user = seedUser;
      } else {
        throw new Error('Unable to load your saved onboarding profile from the server.');
      }

      if (user.role === 'admin') {
        return {
          user,
          step: 'completed',
          facultyStep: 'DASHBOARD',
          route: '/admin/dashboard',
          reconcilePatch: {}
        };
      }

      const isFaculty = user.role === 'faculty';
      const [facultyTimetableRecord, studentTimetableRecord] = isFaculty
        ? [await facultyTimetableService.getFacultyTimetableStrict(uid), undefined]
        : [undefined, await timetableService.getTimetableRecordStrict(uid)];

      const resolution = reconcileUserOnboardingState(user, firebaseEmailVerified, {
        facultyTimetableRecord,
        studentTimetableRecord
      });

      if (Object.keys(resolution.reconcilePatch).length > 0 && isSameAuthUser && activeUser) {
        try {
          if (resolution.reconcilePatch.emailVerified === true && activeUser.emailVerified) {
            await activeUser.getIdToken(true);
          }
          await setDoc(
            doc(db, 'users', uid),
            stripUndefined({
              ...resolution.reconcilePatch,
              updatedAt: new Date().toISOString()
            }),
            { merge: true }
          );
        } catch (err) {
          console.warn('[Onboarding] Reconciliation write warning:', err);
          if (options?.throwOnReconcileError) {
            throw err;
          }
        }
      }

      return resolution;
    })();

    if (!options?.throwOnReconcileError) {
      inFlightSyncByUid.set(uid, task);
    }

    try {
      return await task;
    } finally {
      if (inFlightSyncByUid.get(uid) === task) {
        inFlightSyncByUid.delete(uid);
      }
    }
  }
};
