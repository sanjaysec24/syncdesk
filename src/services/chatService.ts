import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ChatMessage } from '../types';

export const chatService = {
  async getMessages(channelId = 'general'): Promise<ChatMessage[]> {
    try {
      const q = query(
        collection(db, 'messages'),
        where('channelId', '==', channelId),
        limit(100)
      );
      const snap = await getDocs(q);
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as ChatMessage));
      return list.sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''));
    } catch (err) {
      console.warn('Firestore getMessages error:', err);
      return [];
    }
  },

  subscribeToMessages(
    channelId = 'general',
    onData: (messages: ChatMessage[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    const q = query(
      collection(db, 'messages'),
      where('channelId', '==', channelId),
      limit(100)
    );

    return onSnapshot(
      q,
      snapshot => {
        const msgs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ChatMessage));
        // Sort chronologically
        const sorted = msgs.sort((a, b) => {
          const tA = (a as any).createdAt?.toMillis ? (a as any).createdAt.toMillis() : Date.parse(a.timestamp || '') || 0;
          const tB = (b as any).createdAt?.toMillis ? (b as any).createdAt.toMillis() : Date.parse(b.timestamp || '') || 0;
          return tA - tB;
        });
        onData(sorted);
      },
      err => {
        console.warn('subscribeToMessages error:', err);
        onError?.(err);
      }
    );
  },

  async sendMessage(message: {
    senderId: string;
    senderName: string;
    senderAvatar: string;
    senderRole: ChatMessage['senderRole'];
    content: string;
    channelId?: string;
  }): Promise<void> {
    try {
      await addDoc(collection(db, 'messages'), {
        ...message,
        channelId: message.channelId || 'general',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAt: serverTimestamp()
      });
    } catch (err) {
      console.warn('Firestore sendMessage error:', err);
      throw err;
    }
  }
};
