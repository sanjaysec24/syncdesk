import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  addDoc
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';

export interface AnnouncementItem {
  id: string;
  title: string;
  description: string;
  category: 'General' | 'Academic' | 'Idea Lab' | 'Placement' | 'Urgent';
  priority: 'low' | 'normal' | 'urgent';
  targetAudience: 'all' | 'students' | 'faculty';
  status: 'draft' | 'published' | 'archived';
  authorName: string;
  authorUid: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export const announcementService = {
  subscribeToAnnouncements(
    onData: (items: AnnouncementItem[]) => void,
    onError: (error: Error) => void
  ): () => void {
    const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      snapshot => {
        const items = snapshot.docs.map(d => ({
          id: d.id,
          ...d.data()
        } as AnnouncementItem));
        onData(items);
      },
      err => {
        console.warn('[AnnouncementService] Failed to subscribe to /announcements:', err);
        // Fallback to un-ordered query if index is building
        const fallbackQuery = collection(db, 'announcements');
        return onSnapshot(
          fallbackQuery,
          fallbackSnap => {
            const items = fallbackSnap.docs.map(d => ({
              id: d.id,
              ...d.data()
            } as AnnouncementItem)).sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
            onData(items);
          },
          fallbackErr => {
            onError(fallbackErr);
          }
        );
      }
    );
  },

  async createAnnouncement(
    payload: Omit<AnnouncementItem, 'id' | 'createdAt' | 'updatedAt' | 'authorName' | 'authorUid'>,
    actorName: string
  ): Promise<string> {
    const now = new Date().toISOString();
    const uid = auth.currentUser?.uid || 'admin';
    const docRef = doc(collection(db, 'announcements'));

    const item: AnnouncementItem = {
      id: docRef.id,
      ...payload,
      authorName: actorName.trim() || 'Administrator',
      authorUid: uid,
      createdAt: now,
      updatedAt: now,
      publishedAt: payload.status === 'published' ? now : undefined
    };

    await setDoc(docRef, item);

    // Also record activity log
    await addDoc(collection(db, 'activityLogs'), {
      action: 'Created Announcement',
      target: item.title,
      summary: `Administrator ${actorName} created announcement "${item.title}".`,
      actorUid: uid,
      userName: actorName,
      userAvatar: '',
      category: 'admin',
      createdAt: now,
      timestamp: now
    });

    return docRef.id;
  },

  async updateAnnouncement(
    id: string,
    payload: Partial<AnnouncementItem>,
    actorName: string
  ): Promise<void> {
    const now = new Date().toISOString();
    const uid = auth.currentUser?.uid || 'admin';
    const ref = doc(db, 'announcements', id);

    const updateData: any = {
      ...payload,
      updatedAt: now
    };
    if (payload.status === 'published') {
      updateData.publishedAt = now;
    }

    await updateDoc(ref, updateData);

    await addDoc(collection(db, 'activityLogs'), {
      action: 'Updated Announcement',
      target: payload.title || id,
      summary: `Administrator ${actorName} updated announcement.`,
      actorUid: uid,
      userName: actorName,
      userAvatar: '',
      category: 'admin',
      createdAt: now,
      timestamp: now
    });
  },

  async deleteAnnouncement(id: string, title: string, actorName: string): Promise<void> {
    const now = new Date().toISOString();
    const uid = auth.currentUser?.uid || 'admin';
    await deleteDoc(doc(db, 'announcements', id));

    await addDoc(collection(db, 'activityLogs'), {
      action: 'Deleted Announcement',
      target: title,
      summary: `Administrator ${actorName} deleted announcement "${title}".`,
      actorUid: uid,
      userName: actorName,
      userAvatar: '',
      category: 'admin',
      createdAt: now,
      timestamp: now
    });
  }
};
