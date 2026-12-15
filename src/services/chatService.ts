import {
  collection,
  addDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { ChatMessage, ChatMessageType } from '../types';
import { isUserAccountDeactivated } from '../utils/adminGovernance';
import { getGroupChatChannelId } from '../utils/groupGovernance';
import { computeChatMessageType, isSafeImageUrl } from '../utils/cloudinaryMedia';
import { assertNoUndefinedDeep, stripUndefinedDeep } from '../utils/membershipAdmin';
import { OperationType, handleFirestoreError } from '../utils/firestoreError';
import { isValidSnapshotDisplayName, sanitizeFullNameInput } from '../utils/userDisplayName';

const sortMessagesChronologically = (msgs: ChatMessage[]): ChatMessage[] => {
  return [...msgs].sort((a, b) => {
    const tA = (a as any).createdAt?.toMillis
      ? (a as any).createdAt.toMillis()
      : Date.parse(a.timestamp || '') || 0;
    const tB = (b as any).createdAt?.toMillis
      ? (b as any).createdAt.toMillis()
      : Date.parse(b.timestamp || '') || 0;
    return tA - tB;
  });
};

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
      return sortMessagesChronologically(list);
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
      limit(150)
    );

    return onSnapshot(
      q,
      snapshot => {
        const msgs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ChatMessage));
        onData(sortMessagesChronologically(msgs));
      },
      err => {
        console.warn('subscribeToMessages error:', err);
        onError?.(err);
      }
    );
  },

  subscribeToGroupMessages(
    groupId: string,
    onData: (messages: ChatMessage[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    if (!groupId) {
      onData([]);
      return () => {};
    }
    const q = query(collection(db, 'groups', groupId, 'messages'), limit(200));
    return onSnapshot(
      q,
      snapshot => {
        const msgs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ChatMessage));
        onData(sortMessagesChronologically(msgs));
      },
      err => {
        const msg = handleFirestoreError(
          err,
          OperationType.LIST,
          `groups/${groupId}/messages`,
          { fallbackMessage: 'Unable to load team discussion messages.' }
        );
        onError?.(new Error(msg));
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
    imageUrl?: string;
    imagePublicId?: string;
    messageType?: ChatMessageType;
    groupId?: string;
    deskId?: string;
    channelType?: ChatMessage['channelType'];
  }): Promise<void> {
    const activeUid = auth.currentUser?.uid;
    if (!activeUid || activeUid !== message.senderId) {
      throw new Error('Authentication mismatch: You can only send messages as yourself.');
    }

    const trimmedContent = (message.content || '').trim();
    const trimmedImageUrl = (message.imageUrl || '').trim();
    if (!trimmedContent && !trimmedImageUrl) {
      throw new Error('Enter a message or attach an image before sending.');
    }
    if (trimmedImageUrl && !isSafeImageUrl(trimmedImageUrl)) {
      throw new Error('Attachment image URL must use https://.');
    }

    let userSnap;
    try {
      userSnap = await getDoc(doc(db, 'users', message.senderId));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${message.senderId}`, {
        fallbackMessage: 'Unable to verify messaging permissions for your account.',
        throwFormatted: true
      });
    }

    if (userSnap && userSnap.exists()) {
      const userData = userSnap.data() as any;
      if (isUserAccountDeactivated(userData)) {
        throw new Error('Your account has been deactivated by an administrator.');
      }
      if (userData?.restrictions?.messagingRestricted === true) {
        throw new Error(
          userData?.restrictions?.restrictionReason
            ? `Messaging is restricted: ${userData.restrictions.restrictionReason}`
            : 'Campus messaging is currently restricted for your account.'
        );
      }
    }

    const resolvedChannelId = message.groupId
      ? getGroupChatChannelId(message.groupId)
      : message.channelId || 'general';
    const messageType = message.messageType || computeChatMessageType(trimmedContent, trimmedImageUrl);

    const rawSenderName = isValidSnapshotDisplayName(message.senderName)
      ? sanitizeFullNameInput(message.senderName)
      : 'User';
    const boundedSenderName = (rawSenderName || 'User').slice(0, 120);

    const rawAvatar = typeof message.senderAvatar === 'string' ? message.senderAvatar.trim() : '';
    const safeSenderAvatar =
      rawAvatar && !rawAvatar.startsWith('data:') && rawAvatar.length <= 1000 ? rawAvatar : '';

    const normalizedSenderRole: ChatMessage['senderRole'] =
      message.senderRole === 'admin' || message.senderRole === 'faculty'
        ? message.senderRole
        : 'student';

    const payload = stripUndefinedDeep({
      senderId: message.senderId,
      senderName: boundedSenderName,
      senderAvatar: safeSenderAvatar,
      senderRole: normalizedSenderRole,
      content: trimmedContent.slice(0, 4000),
      messageType,
      ...(trimmedImageUrl ? { imageUrl: trimmedImageUrl } : {}),
      ...(message.imagePublicId ? { imagePublicId: message.imagePublicId.slice(0, 300) } : {}),
      channelId: resolvedChannelId,
      ...(message.groupId ? { groupId: message.groupId, channelType: 'group' as const } : {}),
      ...(message.deskId ? { deskId: message.deskId } : {}),
      ...(message.channelType && !message.groupId ? { channelType: message.channelType } : {}),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: serverTimestamp()
    });

    assertNoUndefinedDeep(payload, 'messages.sendMessage');

    if (message.groupId) {
      try {
        await addDoc(collection(db, 'groups', message.groupId, 'messages'), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `groups/${message.groupId}/messages`, {
          fallbackMessage: 'Unable to send message to team discussion.',
          throwFormatted: true
        });
      }
      return;
    }

    try {
      await addDoc(collection(db, 'messages'), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'messages', {
        fallbackMessage: 'Unable to send message.',
        throwFormatted: true
      });
    }
  }
};
