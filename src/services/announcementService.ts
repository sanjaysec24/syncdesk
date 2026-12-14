import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  where,
  addDoc
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Role } from '../types';
import {
  buildAnnouncementCreatePayload,
  buildAnnouncementUpdatePayload,
  filterVisibleAnnouncementsForRole
} from '../utils/announcementAdmin';
import { isValidSnapshotDisplayName, sanitizeFullNameInput } from '../utils/userDisplayName';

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
    let fallbackUnsub: (() => void) | null = null;
    const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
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
        const fallbackQuery = collection(db, 'announcements');
        fallbackUnsub = onSnapshot(
          fallbackQuery,
          fallbackSnap => {
            const items = fallbackSnap.docs
              .map(d => ({
                id: d.id,
                ...d.data()
              } as AnnouncementItem))
              .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
            onData(items);
          },
          fallbackErr => {
            onError(fallbackErr);
          }
        );
      }
    );

    return () => {
      unsub();
      fallbackUnsub?.();
    };
  },

  subscribeToPublishedAnnouncementsForRole(
    role: Role,
    onData: (items: AnnouncementItem[]) => void,
    onError?: (error: Error) => void
  ): () => void {
    const q = query(collection(db, 'announcements'), where('status', '==', 'published'));
    return onSnapshot(
      q,
      snapshot => {
        const raw = snapshot.docs.map(d => ({
          id: d.id,
          ...d.data()
        } as AnnouncementItem));
        onData(filterVisibleAnnouncementsForRole(raw, role));
      },
      err => {
        console.warn('[AnnouncementService] Failed to load published announcements:', err);
        onError?.(err);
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
    const cleanActor = isValidSnapshotDisplayName(actorName)
      ? sanitizeFullNameInput(actorName)
      : 'Administrator';

    const item = buildAnnouncementCreatePayload(payload, docRef.id, cleanActor, uid, now);
    await setDoc(docRef, item);

    await addDoc(collection(db, 'activityLogs'), {
      action: item.status === 'published' ? 'Published Announcement' : 'Created Announcement',
      target: item.title,
      summary: `Administrator ${cleanActor} created announcement "${item.title}" (${item.status}).`,
      actorUid: uid,
      userName: cleanActor,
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
    const cleanActor = isValidSnapshotDisplayName(actorName)
      ? sanitizeFullNameInput(actorName)
      : 'Administrator';

    const updateData = buildAnnouncementUpdatePayload(payload, now);
    await updateDoc(ref, updateData);

    const actionLabel =
      payload.status === 'published'
        ? 'Published Announcement'
        : payload.status === 'archived'
        ? 'Archived Announcement'
        : payload.status === 'draft'
        ? 'Unpublished Announcement'
        : 'Updated Announcement';

    await addDoc(collection(db, 'activityLogs'), {
      action: actionLabel,
      target: payload.title || id,
      summary: `Administrator ${cleanActor} updated announcement (${actionLabel}).`,
      actorUid: uid,
      userName: cleanActor,
      userAvatar: '',
      category: 'admin',
      createdAt: now,
      timestamp: now
    });
  },

  async deleteAnnouncement(id: string, title: string, actorName: string): Promise<void> {
    const now = new Date().toISOString();
    const uid = auth.currentUser?.uid || 'admin';
    const cleanActor = isValidSnapshotDisplayName(actorName)
      ? sanitizeFullNameInput(actorName)
      : 'Administrator';
    await deleteDoc(doc(db, 'announcements', id));

    await addDoc(collection(db, 'activityLogs'), {
      action: 'Deleted Announcement',
      target: title,
      summary: `Administrator ${cleanActor} deleted announcement "${title}".`,
      actorUid: uid,
      userName: cleanActor,
      userAvatar: '',
      category: 'admin',
      createdAt: now,
      timestamp: now
    });
  }
};
