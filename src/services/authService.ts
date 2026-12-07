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
import { adminAuthService } from './adminAuthService';

export const authService = {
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

    const resolvedRole = expectedRole || userRole;

    try {
      const userDoc = await getDoc(doc(db, 'users', cred.user.uid));
      if (userDoc.exists()) {
        const userData = userDoc.data() as User;
        if (expectedRole && userData.role !== expectedRole) {
          await signOut(auth).catch(() => {});
          throw new Error(`Access denied. This portal is for ${expectedRole}s only.`);
        }

        if (userData.role === 'faculty') {
          const resolved = await facultyOnboardingService.syncAndResolveFacultyState(cred.user.uid, {
            ...userData,
            emailVerified: cred.user.emailVerified
          });
          return resolved.user;
        }

        return userData;
      }
    } catch (err: any) {
      if (err.message && (err.message.includes('Access denied') || err.message.includes('role mismatch'))) {
        throw err;
      }
      if (resolvedRole === 'faculty') {
        throw new Error(err?.message || 'Unable to load your Faculty account state. Please try again.');
      }
      console.warn('Profile read warning:', err);
    }

    if (resolvedRole === 'faculty') {
      const initialFacultyUser: User = {
        id: cred.user.uid,
        name: email.split('@')[0],
        email,
        role: 'faculty',
        department: 'Computer Science & Engineering',
        avatar: '',
        status: 'free',
        currentLocation: 'AICTE Idea Lab',
        emailVerified: cred.user.emailVerified,
        timetableSubmitted: false,
        profileCompleted: false,
        timetableCompleted: false,
        deskJoined: false,
        deskDiscoverySkipped: false,
        deskDiscoveryCompleted: false,
        onboardingCompleted: false,
        pendingDeskRequestIds: [],
        currentOnboardingStep: cred.user.emailVerified ? 'PROFILE_COMPLETE' : 'VERIFY_EMAIL',
        ...(!cleanUsername.includes('@') ? { employeeId: username.trim() } : {}),
        updatedAt: new Date().toISOString()
      };

      await setDoc(
        doc(db, 'users', cred.user.uid),
        facultyOnboardingService.stripUndefinedFields(initialFacultyUser),
        { merge: true }
      );
      const resolved = await facultyOnboardingService.syncAndResolveFacultyState(cred.user.uid, initialFacultyUser);
      return resolved.user;
    }

    const defaultUser: User = {
      id: cred.user.uid,
      name: email.split('@')[0],
      email,
      role: expectedRole === 'faculty' ? 'faculty' : 'student',
      department: 'Computer Science & Engineering',
      avatar: '',
      status: 'free',
      currentLocation: 'AICTE Idea Lab',
      timetableSubmitted: false,
      profileCompleted: true
    };
    return defaultUser;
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
    try {
      await sendEmailVerification(cred.user);
    } catch (e) {
      console.warn('Email verification send warning:', e);
    }

    const role = userData.role || 'student';
    const now = new Date().toISOString();

    const rawUser: User = {
      id: cred.user.uid,
      name: userData.name || 'New User',
      email,
      role,
      department: userData.department || 'Computer Science & Engineering',
      year: userData.year,
      designation: userData.designation,
      avatar: userData.avatar || '',
      status: 'free',
      currentLocation: 'AICTE Idea Lab',
      emailVerified: false,
      timetableSubmitted: false,
      profileCompleted: false,
      ...(role === 'faculty'
        ? {
            timetableCompleted: false,
            deskJoined: false,
            deskDiscoverySkipped: false,
            deskDiscoveryCompleted: false,
            onboardingCompleted: false,
            pendingDeskRequestIds: [],
            currentOnboardingStep: 'VERIFY_EMAIL' as const,
            employeeId: username.trim(),
            updatedAt: now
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
      throw new Error('Failed to save username mapping. Registration aborted.');
    }

    try {
      await setDoc(doc(db, 'users', cred.user.uid), newUser);
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] save user profile failed:', err);
      if (role === 'faculty') {
        throw new Error('Failed to save your faculty onboarding record. Please try again.');
      }
    }

    return newUser;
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
