import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  User as FirebaseUser 
} from 'firebase/auth';
import { doc, getDoc, setDoc, collection, getDocs } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { User, Role } from '../types';

export const authService = {
  async loginWithUsername(username: string, pass: string, expectedRole?: Role): Promise<User | null> {
    const cleanUsername = username.trim().toLowerCase();
    
    let email = cleanUsername;
    let userRole: Role | undefined = undefined;

    if (!cleanUsername.includes('@')) {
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

    if (expectedRole && userRole && userRole !== expectedRole && expectedRole !== 'admin') {
      throw new Error(`Access denied. This portal is for ${expectedRole}s only.`);
    }

    const cred = await signInWithEmailAndPassword(auth, email, pass);
    
    try {
      const userDoc = await getDoc(doc(db, 'users', cred.user.uid));
      if (userDoc.exists()) {
        const userData = userDoc.data() as User;
        if (expectedRole && userData.role !== expectedRole && expectedRole !== 'admin' && userData.role !== 'admin') {
          throw new Error(`Account role mismatch. Expected ${expectedRole}.`);
        }
        return userData;
      }
    } catch (err: any) {
      if (err.message && (err.message.includes('Access denied') || err.message.includes('role mismatch'))) {
        throw err;
      }
      console.warn('Profile read warning:', err);
    }

    const defaultUser: User = {
      id: cred.user.uid,
      name: email.split('@')[0],
      email,
      role: expectedRole || (email.includes('admin') ? 'admin' : email.includes('faculty') ? 'faculty' : 'student'),
      department: 'Computer Science & Engineering',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      status: 'free',
      currentLocation: 'AICTE Idea Lab',
      timetableSubmitted: false,
      profileCompleted: true
    };
    return defaultUser;
  },

  async registerUser(username: string, email: string, pass: string, userData: Partial<User>): Promise<User> {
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

    const newUser: User = {
      id: cred.user.uid,
      name: userData.name || 'New User',
      email,
      role: userData.role || 'student',
      department: userData.department || 'Computer Science & Engineering',
      year: userData.year,
      designation: userData.designation,
      avatar: userData.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      status: 'free',
      currentLocation: 'AICTE Idea Lab',
      timetableSubmitted: false,
      profileCompleted: false,
      ...(userData.role === 'student' ? { regNumber: username } : { employeeId: username })
    };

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
