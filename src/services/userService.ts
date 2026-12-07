import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  collection,
  getDocs,
  query,
  where,
  Unsubscribe
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { User } from '../types';

const stripUndefined = <T extends Record<string, any>>(obj: T): Partial<T> => {
  const cleaned: Record<string, any> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) cleaned[k] = v;
  });
  return cleaned as Partial<T>;
};

// Identity, role, and system fields that users may never overwrite via profile editing
const IMMUTABLE_PROFILE_KEYS = new Set([
  'id',
  'role',
  'adminTier',
  'regNumber',
  'employeeId',
  'email',
  'emailVerified',
  'isDeleted',
  'deletedAt',
  'deletedBy',
  'rejectedDeskRequestIds',
  'pendingMembershipRequests'
]);

export const isValidExternalProfileUrl = (value: string): boolean => {
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

export const userService = {
  async getUserProfileStrict(uid: string): Promise<User | null> {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return snap.data() as User;
    }
    return null;
  },

  subscribeToUserProfile(
    uid: string,
    onProfile: (user: User | null) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    return onSnapshot(
      doc(db, 'users', uid),
      snap => {
        if (snap.exists()) {
          onProfile(snap.data() as User);
        } else {
          onProfile(null);
        }
      },
      err => {
        console.warn('[Firestore Diagnostic] subscribeToUserProfile error:', {
          path: `users/${uid}`,
          code: err?.code,
          message: err?.message
        });
        onError?.(err);
      }
    );
  },

  async getUserProfile(uid: string): Promise<User | null> {
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        return snap.data() as User;
      }
      return null;
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] getUserProfile failed:', {
        path: `users/${uid}`,
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      return null;
    }
  },

  async updateOwnProfile(uid: string, fields: Partial<User>): Promise<Partial<User>> {
    const activeUid = auth.currentUser?.uid;
    if (!activeUid || activeUid !== uid) {
      throw new Error('Authentication mismatch: You can only update your own profile.');
    }

    const sanitized: Record<string, any> = {};
    Object.entries(fields).forEach(([key, value]) => {
      if (IMMUTABLE_PROFILE_KEYS.has(key)) return;
      if (value !== undefined) {
        sanitized[key] = value;
      }
    });

    const payload = stripUndefined({
      ...sanitized,
      updatedAt: new Date().toISOString()
    });

    await setDoc(doc(db, 'users', uid), payload, { merge: true });
    return payload as Partial<User>;
  },

  async updateUserProfile(
    uid: string,
    fields: Partial<User>,
    options?: { throwOnError?: boolean; preserveProfileCompleted?: boolean }
  ): Promise<void> {
    const cleanFields = stripUndefined({
      ...fields,
      ...(options?.preserveProfileCompleted ? {} : { profileCompleted: fields.profileCompleted ?? true }),
      updatedAt: new Date().toISOString()
    });

    try {
      await setDoc(doc(db, 'users', uid), cleanFields, { merge: true });
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] updateUserProfile failed:', {
        path: `users/${uid}`,
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      if (options?.throwOnError) {
        throw err;
      }
    }
  },

  async getAllUsers(): Promise<User[]> {
    try {
      const snap = await getDocs(collection(db, 'users'));
      return snap.docs.map(d => ({ ...d.data(), id: d.id } as User));
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] getAllUsers failed:', {
        path: 'users',
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      return [];
    }
  },

  async getUsersByRole(role: string): Promise<User[]> {
    try {
      const q = query(collection(db, 'users'), where('role', '==', role));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ ...d.data(), id: d.id } as User));
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] getUsersByRole failed:', {
        path: 'users',
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      return [];
    }
  }
};
