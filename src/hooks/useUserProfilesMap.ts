import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { userDirectoryCache } from '../services/userDirectoryCache';
import { User } from '../types';

/**
 * Resolves and subscribes to `/users/{uid}` profiles for a set of UIDs, combining
 * AppContext's known users (including `currentUser` and admin directory) with
 * deduplicated `/users/{uid}` cache lookups.
 */
export const useUserProfilesMap = (
  uids: Array<string | null | undefined>,
  extraKnownUsers: Array<User | null | undefined> = []
): Map<string, User> => {
  const { users, currentUser, isAuthenticated } = useApp();
  const [cacheVersion, setCacheVersion] = useState(0);

  const normalizedUids = useMemo(() => {
    const set = new Set<string>();
    uids.forEach(raw => {
      const clean = (raw || '').trim();
      if (clean) set.add(clean);
    });
    return Array.from(set).sort();
  }, [uids]);

  const uidsKey = normalizedUids.join('|');

  useEffect(() => {
    const toSeed: User[] = [];
    if (currentUser?.id) toSeed.push(currentUser);
    users.forEach(u => {
      if (u?.id) toSeed.push(u);
    });
    extraKnownUsers.forEach(u => {
      if (u?.id) toSeed.push(u);
    });
    if (toSeed.length > 0) {
      userDirectoryCache.seedProfiles(toSeed);
    }
  }, [currentUser, users, extraKnownUsers]);

  useEffect(() => {
    const unsub = userDirectoryCache.subscribe(() => {
      setCacheVersion(v => v + 1);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isAuthenticated || normalizedUids.length === 0) return;

    const knownSet = new Set<string>();
    if (currentUser?.id) knownSet.add(currentUser.id);
    users.forEach(u => {
      if (u?.id) knownSet.add(u.id);
    });
    extraKnownUsers.forEach(u => {
      if (u?.id) knownSet.add(u.id);
    });

    const missing = normalizedUids.filter(
      uid => !knownSet.has(uid) && userDirectoryCache.getCachedProfile(uid) === undefined
    );

    if (missing.length > 0) {
      void userDirectoryCache.ensureProfilesByUid(missing);
    }
  }, [isAuthenticated, uidsKey, currentUser?.id, users, extraKnownUsers]);

  return useMemo(() => {
    const map = userDirectoryCache.getSnapshotMap();
    extraKnownUsers.forEach(u => {
      if (u?.id) map.set(u.id, u);
    });
    users.forEach(u => {
      if (u?.id) map.set(u.id, u);
    });
    if (currentUser?.id) {
      map.set(currentUser.id, currentUser);
    }
    return map;
    // cacheVersion ensures re-evaluation when async UID fetches resolve
  }, [cacheVersion, currentUser, users, extraKnownUsers]);
};
