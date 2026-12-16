import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  User as FirebaseUser 
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { User, Role } from '../types';
import { facultyOnboardingService } from './facultyOnboardingService';
import { onboardingService } from './onboardingService';
import { adminAuthService } from './adminAuthService';
import { isUserAccountDeactivated } from '../utils/adminGovernance';
import { isValidSnapshotDisplayName, sanitizeFullNameInput } from '../utils/userDisplayName';
import { normalizeUserGender } from '../utils/userGender';

const pendingRegistrationByUid = new Map<string, Promise<User>>();

export const authService = {
  async waitForPendingRegistration(uid: string): Promise<void> {
    const pending = pendingRegistrationByUid.get(uid);
    if (pending) {
      await pending.catch(() => undefined);
    }
  },

  async loginWithUsername(username: string, pass: string, expectedRole?: Role): Promise<User | null> {
    const cleanUsername = username.trim().toLowerCase();

    let email = cleanUsername;
    let userRole: Role | undefined = undefined;

    if (!cleanUsername.includes('@')) {
      if (expectedRole === 'admin') {
        throw new Error('Please sign in using your authorized Administrator email address.');
      }

      try {
        const usernameDoc = await getDoc(doc(db, 'usernames', cleanUsername));
        if (usernameDoc.exists()) {
          email = usernameDoc.data().email;
          userRole = usernameDoc.data().role;
        } else {
          throw new Error('Registration Number or Faculty ID not found. Please check your credentials or register an account.');
        }
      } catch (err: any) {
        if (err.message && (err.message.includes('not found') || err.message.includes('Access denied'))) {
          throw err;
        }
        console.warn('[Auth] Username lookup warning:', err);
        throw new Error('Invalid Registration Number or Password.');
      }
    }

    if (expectedRole && userRole && userRole !== expectedRole) {
      throw new Error(`Access denied. This portal is for ${expectedRole}s only.`);
    }

    const cred = await signInWithEmailAndPassword(auth, email, pass);

    if (expectedRole === 'admin') {
      const verifiedAdmin = await adminAuthService.verifyAdminSession(cred.user, true);
      return verifiedAdmin.user;
    }

    if (!cred.user.emailVerified) {
      await cred.user.reload().catch(() => {});
    }

    const resolvedRole: Role = expectedRole || userRole || 'student';

    let userData: User | null = null;
    try {
      const userDoc = await getDoc(doc(db, 'users', cred.user.uid));
      if (userDoc.exists()) {
        userData = userDoc.data() as User;
      }
    } catch (err: any) {
      throw new Error(err?.message || 'Unable to load your account profile. Please check your connection and try again.');
    }

    if (userData) {
      if (isUserAccountDeactivated(userData)) {
        await signOut(auth).catch(() => {});
        throw new Error(
          'Your account has been deactivated by an administrator. Contact your department coordinator or administrator.'
        );
      }
      if (expectedRole && userData.role !== expectedRole) {
        await signOut(auth).catch(() => {});
        throw new Error(`Access denied. This portal is for ${expectedRole}s only.`);
      }

      const resolved = await onboardingService.syncAndResolveUserOnboarding(cred.user.uid, userData);
      return resolved.user;
    }

    // Recover missing /users/{uid} record safely without deriving a display name from email
    const now = new Date().toISOString();
    const safeRecoveredFullName = isValidSnapshotDisplayName(cred.user.displayName, email)
      ? sanitizeFullNameInput(cred.user.displayName)
      : '';
    const recoveredUser: User = {
      id: cred.user.uid,
      fullName: safeRecoveredFullName,
      name: safeRecoveredFullName,
      email,
      role: resolvedRole === 'faculty' ? 'faculty' : 'student',
      department: '',
      avatar: '',
      status: 'free',
      currentLocation: 'AICTE Idea Lab',
      emailVerified: cred.user.emailVerified,
      timetableSubmitted: false,
      profileCompleted: false,
      timetableCompleted: false,
      onboardingCompleted: false,
      onboardingStep: cred.user.emailVerified ? 'profile_completion' : 'email_verification',
      ...(resolvedRole === 'faculty'
        ? {
            deskJoined: false,
            deskDiscoverySkipped: false,
            deskDiscoveryCompleted: false,
            pendingDeskRequestIds: [],
            currentOnboardingStep: cred.user.emailVerified ? 'PROFILE_COMPLETE' : 'VERIFY_EMAIL',
            ...(!cleanUsername.includes('@') ? { employeeId: username.trim() } : {})
          }
        : {
            ...(!cleanUsername.includes('@') ? { regNumber: username.trim() } : {})
          }),
      updatedAt: now
    };

    await setDoc(
      doc(db, 'users', cred.user.uid),
      facultyOnboardingService.stripUndefinedFields(recoveredUser),
      { merge: true }
    );
    const resolved = await onboardingService.syncAndResolveUserOnboarding(cred.user.uid, recoveredUser);
    return resolved.user;
  },

  async registerUser(username: string, email: string, pass: string, userData: Partial<User>): Promise<User> {
    if (userData.role === 'admin') {
      throw new Error('Public administrator registration is disabled.');
    }

    const cleanUsername = username.trim().toLowerCase();

    try {
      const usernameDoc = await getDoc(doc(db, 'usernames', cleanUsername));
      if (usernameDoc.exists()) {
        throw new Error('Username (Registration Number or Faculty ID) is already registered.');
      }
    } catch (err: any) {
      if (err.message && err.message.includes('already registered')) {
        throw err;
      }
      console.warn('[Firestore Diagnostic] registerUser username check warning:', err);
    }

    const cred = await createUserWithEmailAndPassword(auth, email, pass);

    const finalizeRegistrationTask = (async (): Promise<User> => {
      const role = userData.role || 'student';
      const now = new Date().toISOString();
      const enteredFullName = sanitizeFullNameInput(userData.fullName || userData.name);
      if (!enteredFullName) {
        throw new Error('Full Name is required to create your Sync Desk account.');
      }
      const normalizedGender = normalizeUserGender(userData.gender);

      const rawUser: User = {
        id: cred.user.uid,
        fullName: enteredFullName,
        name: enteredFullName,
        email,
        role,
        department: userData.department || 'Computer Science & Engineering',
        year: userData.year,
        designation: userData.designation,
        ...(userData.residentialStatus ? { residentialStatus: userData.residentialStatus } : {}),
        ...(normalizedGender ? { gender: normalizedGender } : {}),
        avatar: userData.avatar || '',
        status: 'free',
        currentLocation: 'AICTE Idea Lab',
        emailVerified: false,
        profileCompleted: false,
        timetableSubmitted: false,
        timetableCompleted: false,
        onboardingCompleted: false,
        onboardingStep: 'email_verification',
        updatedAt: now,
        ...(role === 'faculty'
          ? {
              deskJoined: false,
              deskDiscoverySkipped: false,
              deskDiscoveryCompleted: false,
              pendingDeskRequestIds: [],
              currentOnboardingStep: 'VERIFY_EMAIL' as const,
              employeeId: username.trim()
            }
          : role === 'student'
          ? { regNumber: username.trim() }
          : { employeeId: username.trim() })
      };

      const newUser = facultyOnboardingService.stripUndefinedFields(rawUser) as User;

      try {
        await setDoc(doc(db, 'usernames', cleanUsername), {
          email,
          uid: cred.user.uid,
          role: newUser.role
        });
      } catch (err: any) {
        console.warn('[Firestore Diagnostic] save username mapping failed:', err);
        await cred.user.delete().catch(() => {});
        throw new Error('Failed to reserve your ID mapping. Please verify your ID and try again.');
      }

      try {
        await setDoc(doc(db, 'users', cred.user.uid), newUser);
      } catch (err: any) {
        console.warn('[Firestore Diagnostic] save user profile failed:', err);
        await cred.user.delete().catch(() => {});
        throw new Error('Failed to save your account onboarding record. Please try again.');
      }

      try {
        await sendEmailVerification(cred.user);
      } catch (e) {
        console.warn('Email verification send warning:', e);
      }

      return newUser;
    })();

    pendingRegistrationByUid.set(cred.user.uid, finalizeRegistrationTask);
    try {
      return await finalizeRegistrationTask;
    } finally {
      if (pendingRegistrationByUid.get(cred.user.uid) === finalizeRegistrationTask) {
        pendingRegistrationByUid.delete(cred.user.uid);
      }
    }
  },

  async sendPasswordReset(usernameOrEmail: string): Promise<void> {
    const queryStr = usernameOrEmail.trim().toLowerCase();
    let email = queryStr;
    if (!queryStr.includes('@')) {
      const usernameDoc = await getDoc(doc(db, 'usernames', queryStr));
      if (!usernameDoc.exists()) {
        throw new Error('Account not found.');
      }
      email = usernameDoc.data().email;
    }
    await sendPasswordResetEmail(auth, email);
  },

  async logout(): Promise<void> {
    await signOut(auth);
  },

  onAuthStateChange(callback: (firebaseUser: FirebaseUser | null) => void) {
    return onAuthStateChanged(auth, callback);
  }
};
