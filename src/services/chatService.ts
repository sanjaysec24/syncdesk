import { collection, addDoc, getDocs, query, orderBy, limit, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ChatMessage } from '../types';
import { MOCK_CHAT_MESSAGES } from '../mock/mockData';

export const chatService = {
  async getMessages(channelId = 'general'): Promise<ChatMessage[]> {
    try {
      const q = query(collection(db, 'messages'), orderBy('timestamp', 'asc'), limit(100));
      const snap = await getDocs(q);
      const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() } as ChatMessage));
      return msgs.length > 0 ? msgs : MOCK_CHAT_MESSAGES;
    } catch (err) {
      console.warn('Firestore getMessages error, falling back:', err);
      return MOCK_CHAT_MESSAGES;
    }
  },

  async sendMessage(message: Omit<ChatMessage, 'id' | 'timestamp'>): Promise<void> {
    try {
      await addDoc(collection(db, 'messages'), {
        ...message,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAt: serverTimestamp()
      });
    } catch (err) {
      console.warn('Firestore sendMessage error:', err);
    }
  }
};
