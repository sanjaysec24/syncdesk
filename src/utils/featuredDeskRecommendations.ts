import { GroupTeam } from '../types';

export const FEATURED_POPUP_STORAGE_PREFIX = 'syncdesk_featured_desk_popup_dismissed:';

export interface SelectRecommendedDesksParams {
  desks: GroupTeam[];
  uid: string;
  joinedDeskIds: Iterable<string>;
  pendingDeskIds?: Iterable<string>;
  rejectedDeskIds?: Iterable<string>;
  deskJoinRestricted?: boolean;
  maxCount?: number;
}

export const isActiveEligibleDesk = (desk: Partial<GroupTeam>): boolean => {
  if (!desk || !desk.id) return false;
  if (desk.isDeleted === true || Boolean(desk.deletedAt)) return false;
  if (desk.isSuspended === true || desk.status === 'suspended') return false;
  if (desk.status === 'archived' || desk.status === 'inactive') return false;
  if (desk.isActive === false) return false;
  return true;
};

export const isFeaturedOfficialDesk = (desk: Partial<GroupTeam>): boolean => {
  if (!isActiveEligibleDesk(desk)) return false;
  return (
    desk.isFeatured === true ||
    desk.featured === true ||
    (typeof desk.featuredOrder === 'number' && Number.isFinite(desk.featuredOrder)) ||
    (typeof desk.featuredRank === 'number' && Number.isFinite(desk.featuredRank))
  );
};

export const getFeaturedSortOrder = (desk: Partial<GroupTeam>): number => {
  if (typeof desk.featuredOrder === 'number' && Number.isFinite(desk.featuredOrder)) {
    return desk.featuredOrder;
  }
  if (typeof desk.featuredRank === 'number' && Number.isFinite(desk.featuredRank)) {
    return desk.featuredRank;
  }
  return Number.MAX_SAFE_INTEGER;
};

const getEffectiveMemberCount = (desk: GroupTeam): number => {
  if (typeof desk.membersCount === 'number' && Number.isFinite(desk.membersCount)) {
    return desk.membersCount;
  }
  return Array.isArray(desk.members) ? desk.members.length : 0;
};

export const selectFeaturedRecommendedDesks = (
  params: SelectRecommendedDesksParams
): GroupTeam[] => {
  const {
    desks,
    uid,
    joinedDeskIds,
    pendingDeskIds = [],
    rejectedDeskIds = [],
    deskJoinRestricted = false,
    maxCount = 2
  } = params;

  if (!uid || deskJoinRestricted) return [];

  const activeJoinedSet = new Set<string>();
  for (const id of joinedDeskIds) {
    if (id) activeJoinedSet.add(id);
  }

  desks.forEach(desk => {
    if (!desk?.id) return;
    if (desk.leaderId === uid || (Array.isArray(desk.members) && desk.members.includes(uid))) {
      activeJoinedSet.add(desk.id);
    }
  });

  // Never show recommendations if user has already joined at least one desk
  if (activeJoinedSet.size > 0) {
    return [];
  }

  const pendingSet = new Set<string>();
  for (const id of pendingDeskIds) {
    if (id) pendingSet.add(id);
  }
  desks.forEach(desk => {
    if (desk?.id && Array.isArray(desk.pendingRequests) && desk.pendingRequests.includes(uid)) {
      pendingSet.add(desk.id);
    }
  });

  const rejectedSet = new Set<string>();
  for (const id of rejectedDeskIds) {
    if (id) rejectedSet.add(id);
  }

  const seenIds = new Set<string>();
  const eligible: GroupTeam[] = [];

  for (const desk of desks) {
    if (!isActiveEligibleDesk(desk)) continue;
    if (seenIds.has(desk.id)) continue;
    seenIds.add(desk.id);

    if (activeJoinedSet.has(desk.id)) continue;
    if (rejectedSet.has(desk.id)) continue;

    const policy = desk.joiningPolicy || 'open';
    if (policy === 'restricted') continue;

    eligible.push(desk);
  }

  eligible.sort((a, b) => {
    const aFeatured = isFeaturedOfficialDesk(a);
    const bFeatured = isFeaturedOfficialDesk(b);
    if (aFeatured !== bFeatured) {
      return aFeatured ? -1 : 1;
    }

    if (aFeatured && bFeatured) {
      const orderDiff = getFeaturedSortOrder(a) - getFeaturedSortOrder(b);
      if (orderDiff !== 0) return orderDiff;
    }

    const aPending = pendingSet.has(a.id);
    const bPending = pendingSet.has(b.id);
    if (aPending !== bPending) {
      return aPending ? 1 : -1;
    }

    const aOpen = (a.joiningPolicy || 'open') === 'open';
    const bOpen = (b.joiningPolicy || 'open') === 'open';
    if (aOpen !== bOpen) {
      return aOpen ? -1 : 1;
    }

    const countDiff = getEffectiveMemberCount(b) - getEffectiveMemberCount(a);
    if (countDiff !== 0) return countDiff;

    return (a.name || '').localeCompare(b.name || '');
  });

  const limit = Math.max(1, Math.min(2, maxCount));
  return eligible.slice(0, limit);
};

const resolveStorage = (storage?: Storage | null): Storage | null => {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

export const getFeaturedPopupStorageKey = (uid: string): string => {
  return `${FEATURED_POPUP_STORAGE_PREFIX}${uid}`;
};

export const isFeaturedPopupDismissedInSession = (
  uid: string,
  storage?: Storage | null
): boolean => {
  if (!uid) return true;
  const targetStorage = resolveStorage(storage);
  if (!targetStorage) return false;
  try {
    return targetStorage.getItem(getFeaturedPopupStorageKey(uid)) === '1';
  } catch {
    return false;
  }
};

export const markFeaturedPopupDismissedInSession = (
  uid: string,
  storage?: Storage | null
): void => {
  if (!uid) return;
  const targetStorage = resolveStorage(storage);
  if (!targetStorage) return;
  try {
    targetStorage.setItem(getFeaturedPopupStorageKey(uid), '1');
  } catch {
    // Ignore storage quota or sandbox restrictions gracefully
  }
};

export const clearFeaturedPopupDismissedInSession = (
  uid: string,
  storage?: Storage | null
): void => {
  if (!uid) return;
  const targetStorage = resolveStorage(storage);
  if (!targetStorage) return;
  try {
    targetStorage.removeItem(getFeaturedPopupStorageKey(uid));
  } catch {
    // Ignore storage access errors
  }
};

export const clearAllFeaturedPopupDismissedInSession = (
  storage?: Storage | null
): void => {
  const targetStorage = resolveStorage(storage);
  if (!targetStorage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < targetStorage.length; i += 1) {
      const key = targetStorage.key(i);
      if (key && key.startsWith(FEATURED_POPUP_STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(key => targetStorage.removeItem(key));
  } catch {
    // Ignore storage access errors
  }
};
