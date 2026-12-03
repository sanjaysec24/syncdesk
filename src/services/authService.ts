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

export const authService = {
  async loginWithUsername(username: string, pass: string): Promise<User | null> {
    const cleanUsername = username.trim().toLowerCase();
    
    // Check if it's an email (for Admin login)
    let email = cleanUsername;
    if (!cleanUsername.includes('@')) {
      try {
        const usernameDoc = await getDoc(doc(db, 'usernames', cleanUsername));
        if (!usernameDoc.exists()) {
          throw new Error('Invalid username or password.');
        }
        email = usernameDoc.data().email;
      } catch (err: any) {
        console.warn('[Firestore Diagnostic] loginWithUsername username lookup failed:', {
          path: `usernames/${cleanUsername}`,
          code: err?.code,
          message: err?.message
        });
        throw err;
      }
    }

    const cred = await signInWithEmailAndPassword(auth, email, pass);
    
    try {
      const userDoc = await getDoc(doc(db, 'users', cred.user.uid));
      if (userDoc.exists()) {
        return userDoc.data() as User;
      }
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] loginWithUsername profile read failed:', {
        path: `users/${cred.user.uid}`,
        uid: cred.user.uid,
        code: err?.code,
        message: err?.message
      });
    }

    // Fallback/auto-create profile if missing
    const defaultUser: User = {
      id: cred.user.uid,
      name: email.split('@')[0],
      email,
      role: email.includes('admin') ? 'admin' : email.includes('faculty') ? 'faculty' : 'student',
      department: 'Computer Science & Engineering',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      status: 'free',
      currentLocation: 'AICTE Idea Lab',
      timetableSubmitted: false,
      profileCompleted: true
    };
    try {
      await setDoc(doc(db, 'users', cred.user.uid), defaultUser, { merge: true });
    } catch (e) {
      console.warn('Could not auto-create missing user profile doc:', e);
    }
    return defaultUser;
  },

  async registerUser(username: string, email: string, pass: string, userData: Partial<User>): Promise<User> {
    const cleanUsername = username.trim().toLowerCase();
    
    // Check username uniqueness
    try {
      const usernameDoc = await getDoc(doc(db, 'usernames', cleanUsername));
      if (usernameDoc.exists()) {
        throw new Error('Username (Registration Number or Faculty ID) is already registered.');
      }
    } catch (err: any) {
      if (err.message && err.message.includes('already registered')) {
        throw err;
      }
      console.warn('[Firestore Diagnostic] registerUser username check warning:', {
        path: `usernames/${cleanUsername}`,
        code: err?.code,
        message: err?.message
      });
    }

    console.log('[Auth Diagnostic] Attempting registration on projectId:', auth.app.options.projectId, 'with email:', email);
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
      profileCompleted: false
    };

    // Save username mapping
    try {
      await setDoc(doc(db, 'usernames', cleanUsername), {
        email,
        uid: cred.user.uid,
        role: newUser.role
      });
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] save username mapping failed:', err);
    }

    // Save user profile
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
