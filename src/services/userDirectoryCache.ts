import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { User } from '../types';

const profileCache = new Map<string, User | null>();
const inflightRequests = new Map<string, Promise<User | null>>();
const subscribers = new Set<() => void>();

const notifySubscribers = () => {
  subscribers.forEach(listener => {
    try {
      listener();
    } catch {
      // Ignore individual subscriber errors
    }
  });
};

export const userDirectoryCache = {
  getCachedProfile(uid?: string | null): User | null | undefined {
    const cleanUid = (uid || '').trim();
    if (!cleanUid) return undefined;
    return profileCache.get(cleanUid);
  },

  getSnapshotMap(): Map<string, User> {
    const map = new Map<string, User>();
    profileCache.forEach((value, key) => {
      if (value) {
        map.set(key, value);
      }
    });
    return map;
  },

  seedProfiles(users: Array<User | null | undefined>): void {
    let changed = false;
    users.forEach(user => {
      if (!user?.id) return;
      const existing = profileCache.get(user.id);
      if (
        !existing ||
        existing.fullName !== user.fullName ||
        existing.name !== user.name ||
        existing.avatar !== user.avatar ||
        existing.updatedAt !== user.updatedAt
      ) {
        profileCache.set(user.id, user);
        changed = true;
      }
    });
    if (changed) {
      notifySubscribers();
    }
  },

  clear(): void {
    profileCache.clear();
    inflightRequests.clear();
    notifySubscribers();
  },

  subscribe(listener: () => void): () => void {
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  },

  async fetchProfileByUid(uid: string): Promise<User | null> {
    const cleanUid = (uid || '').trim();
    if (!cleanUid || !auth.currentUser?.uid) return null;

    if (profileCache.has(cleanUid)) {
      return profileCache.get(cleanUid) ?? null;
    }

    const existingPromise = inflightRequests.get(cleanUid);
    if (existingPromise) {
      return existingPromise;
    }

    const request = (async () => {
      try {
        const snap = await getDoc(doc(db, 'users', cleanUid));
        const profile = snap.exists() ? ({ ...snap.data(), id: snap.id } as User) : null;
        profileCache.set(cleanUid, profile);
        notifySubscribers();
        return profile;
      } catch {
        // Cache miss on transient/permission error only during active session so UI falls back cleanly
        profileCache.set(cleanUid, null);
        return null;
      } finally {
        inflightRequests.delete(cleanUid);
      }
    })();

    inflightRequests.set(cleanUid, request);
    return request;
  },

  async ensureProfilesByUid(uids: Array<string | null | undefined>): Promise<Map<string, User>> {
    const uniqueMissing = Array.from(
      new Set(
        uids
          .map(u => (u || '').trim())
          .filter(uid => Boolean(uid) && !profileCache.has(uid))
      )
    );

    if (uniqueMissing.length > 0 && auth.currentUser?.uid) {
      await Promise.all(uniqueMissing.map(uid => this.fetchProfileByUid(uid)));
    }

    const result = new Map<string, User>();
    uids.forEach(rawUid => {
      const uid = (rawUid || '').trim();
      if (!uid) return;
      const profile = profileCache.get(uid);
      if (profile) {
        result.set(uid, profile);
      }
    });
    return result;
  }
};
