import { collection, addDoc, getDocs, doc, updateDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { NotificationItem } from '../types';
import { MOCK_NOTIFICATIONS } from '../mock/mockData';

export const notificationService = {
  async getNotifications(uid: string): Promise<NotificationItem[]> {
    try {
      const snap = await getDocs(collection(db, 'notifications'));
      const items = snap.docs.map(d => ({ id: d.id, ...d.data() } as NotificationItem));
      return items.length > 0 ? items : MOCK_NOTIFICATIONS;
    } catch (err: any) {
      console.warn('[Firestore Diagnostic] getNotifications failed:', {
        path: 'notifications',
        uid: auth.currentUser?.uid || null,
        code: err?.code,
        message: err?.message
      });
      return MOCK_NOTIFICATIONS;
    }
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
    }
  }
};
