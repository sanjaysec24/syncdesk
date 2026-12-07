import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { NotificationItem } from '../types';

export const notificationService = {
  async getNotifications(uid?: string): Promise<NotificationItem[]> {
    try {
      const snap = await getDocs(collection(db, 'notifications'));
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as NotificationItem));
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] getNotifications failed:', {
        path: 'notifications',
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      return [];
    }
  },

  subscribeToNotifications(
    onData: (items: NotificationItem[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    return onSnapshot(
      collection(db, 'notifications'),
      snapshot => {
        const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as NotificationItem));
        onData(list);
      },
      err => {
        console.warn('subscribeToNotifications error:', err);
        onError?.(err);
      }
    );
  },

  async markAsRead(notifId: string): Promise<void> {
    try {
      await updateDoc(doc(db, 'notifications', notifId), { read: true });
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] markAsRead failed:', {
        path: `notifications/${notifId}`,
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      throw err;
    }
  },

  async addNotification(item: Omit<NotificationItem, 'id'>): Promise<void> {
    try {
      await addDoc(collection(db, 'notifications'), {
        ...item,
        createdAt: new Date().toISOString()
      });
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] addNotification failed:', {
        path: 'notifications',
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      throw err;
    }
  }
};
