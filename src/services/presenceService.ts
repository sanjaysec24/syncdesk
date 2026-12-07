import { collection, doc, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { Role } from '../types';

export const ACTIVE_WINDOW_MS = 5 * 60 * 1000;
const HEARTBEAT_INTERVAL_MS = 90 * 1000;
const MIN_WRITE_GAP_MS = 60 * 1000;

export interface PresenceHeartbeatDoc {
  uid: string;
  role: Role;
  active: boolean;
  lastActiveAt: number;
  updatedAt: string;
}

const lastWriteByUid: Record<string, number> = {};

export const presenceService = {
  async writeHeartbeat(uid: string, role: Role, force = false): Promise<void> {
    const activeUid = auth.currentUser?.uid;
    if (!uid || !activeUid || activeUid !== uid) return;

    const now = Date.now();
    if (!force && lastWriteByUid[uid] && now - lastWriteByUid[uid] < MIN_WRITE_GAP_MS) {
      return;
    }

    lastWriteByUid[uid] = now;
    try {
      await setDoc(
        doc(db, 'presence', uid),
        {
          uid,
          role,
          active: true,
          lastActiveAt: now,
          updatedAt: new Date(now).toISOString()
        } satisfies PresenceHeartbeatDoc,
        { merge: true }
      );
    } catch (err) {
      console.warn('[Presence] Heartbeat write skipped:', err);
    }
  },

  async markOffline(uid: string): Promise<void> {
    const activeUid = auth.currentUser?.uid;
    if (!uid || !activeUid || activeUid !== uid) return;
    delete lastWriteByUid[uid];
    const now = Date.now();
    try {
      await setDoc(
        doc(db, 'presence', uid),
        {
          uid,
          active: false,
          lastActiveAt: now,
          updatedAt: new Date(now).toISOString()
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('[Presence] Offline marker warning:', err);
    }
  },

  startHeartbeat(uid: string, role: Role): () => void {
    if (!uid) return () => {};

    const beatIfVisible = (force = false) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void this.writeHeartbeat(uid, role, force);
    };

    beatIfVisible(false);

    const intervalId = window.setInterval(() => {
      beatIfVisible(false);
    }, HEARTBEAT_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        beatIfVisible(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  },

  subscribeToActiveUsersCount(
    onData: (count: number) => void,
    onError?: (error: Error) => void
  ): () => void {
    let latestDocs: PresenceHeartbeatDoc[] = [];

    const computeAndEmit = () => {
      const cutoff = Date.now() - ACTIVE_WINDOW_MS;
      const distinctActiveUids = new Set<string>();
      latestDocs.forEach(entry => {
        if (
          entry.active === true &&
          typeof entry.lastActiveAt === 'number' &&
          Number.isFinite(entry.lastActiveAt) &&
          entry.lastActiveAt >= cutoff &&
          entry.uid
        ) {
          distinctActiveUids.add(entry.uid);
        }
      });
      onData(distinctActiveUids.size);
    };

    const q = query(collection(db, 'presence'), where('active', '==', true));
    const unsubSnapshot = onSnapshot(
      q,
      snapshot => {
        latestDocs = snapshot.docs.map(d => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            role: (data.role as Role) || 'student',
            active: Boolean(data.active),
            lastActiveAt: Number(data.lastActiveAt) || 0,
            updatedAt: String(data.updatedAt || '')
          };
        });
        computeAndEmit();
      },
      err => {
        console.warn('[Presence] Active users subscription error:', err);
        onError?.(err);
      }
    );

    // Re-evaluate 5-minute expiration locally so stale heartbeats expire cleanly even without new writes.
    const expiryTicker = window.setInterval(() => {
      computeAndEmit();
    }, 30_000);

    return () => {
      unsubSnapshot();
      window.clearInterval(expiryTicker);
    };
  }
};
