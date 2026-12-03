import { doc, getDoc, updateDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { User } from '../types';
import { MOCK_USERS } from '../mock/mockData';

export const userService = {
  async getUserProfile(uid: string): Promise<User | null> {
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        return snap.data() as User;
      }
      return MOCK_USERS.find(u => u.id === uid) || MOCK_USERS[3];
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] getUserProfile failed:', {
        path: `users/${uid}`,
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      return MOCK_USERS.find(u => u.id === uid) || MOCK_USERS[3];
    }
  },

  async updateUserProfile(uid: string, fields: Partial<User>): Promise<void> {
    try {
      await updateDoc(doc(db, 'users', uid), {
        ...fields,
        profileCompleted: true,
        updatedAt: new Date().toISOString()
      });
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] updateUserProfile failed:', {
        path: `users/${uid}`,
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
    }
  },

  async getAllUsers(): Promise<User[]> {
    try {
      const snap = await getDocs(collection(db, 'users'));
      const users = snap.docs.map(d => d.data() as User);
      return users.length > 0 ? users : MOCK_USERS;
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] getAllUsers failed:', {
        path: 'users',
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      return MOCK_USERS;
    }
  },

  async getUsersByRole(role: string): Promise<User[]> {
    try {
      const q = query(collection(db, 'users'), where('role', '==', role));
      const snap = await getDocs(q);
      const users = snap.docs.map(d => d.data() as User);
      return users.length > 0 ? users : MOCK_USERS.filter(u => u.role === role);
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] getUsersByRole failed:', {
        path: 'users',
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      return MOCK_USERS.filter(u => u.role === role);
    }
  }
};
