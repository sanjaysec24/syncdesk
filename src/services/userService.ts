import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
  getDocs,
  query,
  where,
  addDoc,
  Unsubscribe
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { User } from '../types';
import { buildUserGovernanceUpdate, UserRestrictionsInput } from '../utils/adminGovernance';
import { isValidFullNameInput, sanitizeFullNameInput } from '../utils/userDisplayName';
import { normalizeUserGender } from '../utils/userGender';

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
  'pendingMembershipRequests',
  'accountStatus',
  'isDisabled',
  'deactivatedAt',
  'deactivatedBy',
  'restrictions'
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

    const explicitFullName =
      typeof sanitized.fullName === 'string'
        ? sanitizeFullNameInput(sanitized.fullName)
        : typeof sanitized.name === 'string'
        ? sanitizeFullNameInput(sanitized.name)
        : undefined;

    if (explicitFullName !== undefined) {
      if (!isValidFullNameInput(explicitFullName)) {
        throw new Error('Please enter your valid full name rather than an email address or placeholder.');
      }
      sanitized.fullName = explicitFullName;
      sanitized.name = explicitFullName;
    }

    if ('gender' in sanitized) {
      const normalizedGender = normalizeUserGender(sanitized.gender);
      if (!normalizedGender) {
        throw new Error('Please select Male or Female for gender.');
      }
      sanitized.gender = normalizedGender;
    }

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
    const preserveCompleted = options?.preserveProfileCompleted !== false;
    const syncedNameFields: Partial<User> = {};
    const candidateName =
      typeof fields.fullName === 'string'
        ? sanitizeFullNameInput(fields.fullName)
        : typeof fields.name === 'string'
        ? sanitizeFullNameInput(fields.name)
        : undefined;
    if (candidateName !== undefined && isValidFullNameInput(candidateName)) {
      syncedNameFields.fullName = candidateName;
      syncedNameFields.name = candidateName;
    }

    const { gender: rawGender, ...restFields } = fields;
    const normalizedGender = rawGender !== undefined ? normalizeUserGender(rawGender) : null;

    const cleanFields = stripUndefined({
      ...restFields,
      ...syncedNameFields,
      ...(normalizedGender ? { gender: normalizedGender } : {}),
      ...(preserveCompleted ? {} : { profileCompleted: fields.profileCompleted ?? true }),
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
  },

  async adminUpdateUserGovernance(params: {
    uid: string;
    userName: string;
    adminUid: string;
    adminName: string;
    accountStatus?: 'active' | 'deactivated';
    restrictions?: UserRestrictionsInput;
  }): Promise<void> {
    const activeAdminUid = auth.currentUser?.uid || params.adminUid;
    if (!activeAdminUid) {
      throw new Error('Administrator session required to update user account governance.');
    }
    if (!params.uid) {
      throw new Error('Target user ID is required.');
    }

    const nowIso = new Date().toISOString();
    const updatePayload = buildUserGovernanceUpdate({
      adminUid: activeAdminUid,
      nowIso,
      accountStatus: params.accountStatus,
      restrictions: params.restrictions
    });

    await updateDoc(doc(db, 'users', params.uid), updatePayload);

    const cleanAdminName = params.adminName.trim() || 'Administrator';
    const actionLabel =
      params.accountStatus === 'deactivated'
        ? 'Deactivated User Account'
        : params.accountStatus === 'active'
        ? 'Activated User Account'
        : 'Updated User Restrictions';

    const restrictionParts: string[] = [];
    if (params.restrictions?.deskJoinRestricted) restrictionParts.push('Desk Joining Restricted');
    if (params.restrictions?.messagingRestricted) restrictionParts.push('Messaging Restricted');
    const summaryText =
      params.accountStatus === 'deactivated'
        ? `${cleanAdminName} deactivated user account for ${params.userName}.`
        : params.accountStatus === 'active'
        ? `${cleanAdminName} reactivated user account for ${params.userName}.`
        : restrictionParts.length > 0
        ? `${cleanAdminName} applied restrictions (${restrictionParts.join(', ')}) to ${params.userName}.`
        : `${cleanAdminName} cleared account restrictions for ${params.userName}.`;

    await addDoc(collection(db, 'activityLogs'), {
      action: actionLabel,
      target: params.userName,
      summary: summaryText,
      targetUid: params.uid,
      actorUid: activeAdminUid,
      userName: cleanAdminName,
      userAvatar: '',
      category: 'security',
      createdAt: nowIso,
      timestamp: nowIso
    });
  }
};
