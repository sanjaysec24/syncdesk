import { signOut, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { AdminTier, User } from '../types';
import {
  isValidSnapshotDisplayName,
  resolveUserDisplayName,
  sanitizeFullNameInput
} from '../utils/userDisplayName';

export interface VerifiedAdminSession {
  verified: true;
  tier: AdminTier;
  source: 'custom_claims' | 'admins_registry';
  user: User;
}

const resolveClaimsTier = (claims: Record<string, any>): AdminTier | null => {
  if (
    claims.superAdmin === true ||
    claims.super_admin === true ||
    claims.adminTier === 'super_admin' ||
    claims.role === 'super_admin'
  ) {
    return 'super_admin';
  }
  if (claims.admin === true || claims.role === 'admin' || claims.adminTier === 'admin') {
    return 'admin';
  }
  return null;
};

const isRevokedInRegistry = (data?: Record<string, any>): boolean => {
  return Boolean(data && (data.active === false || data.isDeleted === true));
};

const resolveRegistryTier = (data?: Record<string, any>): AdminTier | null => {
  if (!data || isRevokedInRegistry(data)) return null;
  if (data.tier === 'super_admin' || data.role === 'super_admin' || data.superAdmin === true) {
    return 'super_admin';
  }
  if (data.tier === 'admin' || data.role === 'admin') {
    return 'admin';
  }
  return null;
};

const buildVerifiedAdminUser = async (
  firebaseUser: FirebaseUser,
  tier: AdminTier,
  registryData?: Record<string, any>
): Promise<User> => {
  let profileData: Record<string, any> | undefined;
  try {
    const userSnap = await getDoc(doc(db, 'users', firebaseUser.uid));
    if (userSnap.exists()) {
      profileData = userSnap.data();
    }
  } catch {
    // Profile doc is optional for Admins; display falls back cleanly to neutral label.
  }

  const email = firebaseUser.email || (typeof registryData?.email === 'string' ? registryData.email : '');
  const registryResolved = resolveUserDisplayName(
    {
      fullName: typeof registryData?.fullName === 'string' ? registryData.fullName : undefined,
      name: typeof registryData?.name === 'string' ? registryData.name : undefined,
      email
    },
    ''
  );
  const profileResolved = resolveUserDisplayName(
    {
      fullName: typeof profileData?.fullName === 'string' ? profileData.fullName : undefined,
      name: typeof profileData?.name === 'string' ? profileData.name : undefined,
      email
    },
    ''
  );
  const authDisplayName = isValidSnapshotDisplayName(firebaseUser.displayName, email)
    ? sanitizeFullNameInput(firebaseUser.displayName)
    : '';
  const resolvedFullName = profileResolved || registryResolved || authDisplayName;
  const displayName = resolvedFullName || 'Administrator';

  const avatar =
    (typeof registryData?.avatar === 'string' && registryData.avatar) ||
    (typeof profileData?.avatar === 'string' && profileData.avatar) ||
    firebaseUser.photoURL ||
    '';

  return {
    id: firebaseUser.uid,
    fullName: resolvedFullName,
    name: displayName,
    email,
    role: 'admin',
    adminTier: tier,
    department:
      (typeof registryData?.department === 'string' && registryData.department) ||
      (typeof profileData?.department === 'string' && profileData.department) ||
      'Administration',
    designation:
      tier === 'super_admin'
        ? 'Super Admin'
        : (typeof registryData?.designation === 'string' && registryData.designation) || 'Regular Admin',
    avatar,
    status: 'free',
    emailVerified: firebaseUser.emailVerified,
    timetableSubmitted: true,
    profileCompleted: true,
    onboardingCompleted: true
  };
};

export const adminAuthService = {
  async verifyAdminSession(
    firebaseUser: FirebaseUser,
    forceTokenRefresh = true
  ): Promise<VerifiedAdminSession> {
    const tokenResult = await firebaseUser.getIdTokenResult(forceTokenRefresh);
    const claimsTier = resolveClaimsTier(tokenResult.claims as Record<string, any>);

    let registryData: Record<string, any> | undefined;
    let registryTier: AdminTier | null = null;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
      if (adminSnap.exists()) {
        registryData = adminSnap.data();
        registryTier = resolveRegistryTier(registryData);
      }
    } catch (err: any) {
      // Only fail if no valid custom claim was already present on the signed token.
      if (!claimsTier) {
        await signOut(auth).catch(() => {});
        throw new Error(err?.message || 'Unable to verify administrator authorization.');
      }
    }

    if (isRevokedInRegistry(registryData)) {
      await signOut(auth).catch(() => {});
      throw new Error('Your administrator account has been deactivated by a Super Admin.');
    }

    const effectiveTier: AdminTier | null =
      claimsTier === 'super_admin' || registryTier === 'super_admin'
        ? 'super_admin'
        : claimsTier || registryTier;

    if (!effectiveTier) {
      await signOut(auth).catch(() => {});
      throw new Error('Access denied. This account is not authorized as an Administrator.');
    }

    const user = await buildVerifiedAdminUser(firebaseUser, effectiveTier, registryData);
    return {
      verified: true,
      tier: effectiveTier,
      source: claimsTier ? 'custom_claims' : 'admins_registry',
      user
    };
  },

  async tryVerifyAdminSession(firebaseUser: FirebaseUser): Promise<VerifiedAdminSession | null> {
    const tokenResult = await firebaseUser.getIdTokenResult(false);
    const claimsTier = resolveClaimsTier(tokenResult.claims as Record<string, any>);

    let registryData: Record<string, any> | undefined;
    let registryTier: AdminTier | null = null;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
      if (adminSnap.exists()) {
        registryData = adminSnap.data();
        registryTier = resolveRegistryTier(registryData);
      }
    } catch (err: any) {
      // Permission denied means user is not in /admins registry; only rethrow non-permission errors when claims aren't present.
      if (!claimsTier && err?.code !== 'permission-denied') {
        throw err;
      }
    }

    if (isRevokedInRegistry(registryData)) {
      await signOut(auth).catch(() => {});
      return null;
    }

    const effectiveTier: AdminTier | null =
      claimsTier === 'super_admin' || registryTier === 'super_admin'
        ? 'super_admin'
        : claimsTier || registryTier;

    if (!effectiveTier) {
      return null;
    }

    const user = await buildVerifiedAdminUser(firebaseUser, effectiveTier, registryData);
    return {
      verified: true,
      tier: effectiveTier,
      source: claimsTier ? 'custom_claims' : 'admins_registry',
      user
    };
  }
};
