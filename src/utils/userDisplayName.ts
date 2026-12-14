import { User } from '../types';

export type UserDisplaySource = {
  id?: string;
  fullName?: string | null;
  name?: string | null;
  email?: string | null;
};

const EMAIL_LIKE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

const PLACEHOLDER_DISPLAY_NAMES = new Set([
  'anonymous',
  'unnamed',
  'unnamed user',
  'new user',
  'account holder',
  'unknown',
  'unknown user',
  'campus member',
  'desk member',
  'group member',
  'sync desk member',
  'a desk member',
  'user',
  'member',
  'leader',
  'group leader'
]);

/**
 * Returns true if the candidate string is shaped like an email address.
 */
export const looksLikeEmailAddress = (value?: string | null): boolean => {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return false;
  if (EMAIL_LIKE_REGEX.test(trimmed)) return true;
  return trimmed.includes('@') && !/\s/.test(trimmed);
};

/**
 * Returns true if the candidate string matches a generic system placeholder label.
 */
export const isPlaceholderDisplayName = (value?: string | null): boolean => {
  const normalized = (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!normalized) return true;
  return PLACEHOLDER_DISPLAY_NAMES.has(normalized);
};

/**
 * Returns true when a legacy display name looks like an email address or
 * matches the local-part username derived from the user's email address.
 */
export const looksEmailDerivedName = (value?: string | null, email?: string | null): boolean => {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return false;
  if (looksLikeEmailAddress(trimmed)) return true;

  const cleanEmail = (email ?? '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) return false;

  const emailLocalPart = cleanEmail.split('@')[0]?.trim().toLowerCase();
  if (!emailLocalPart) return false;

  return trimmed.toLowerCase() === emailLocalPart;
};

/**
 * Validates whether a user-entered full name is genuine and safe to store.
 */
export const isValidFullNameInput = (value?: string | null): boolean => {
  const trimmed = (value ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed || trimmed.length > 120) return false;
  if (looksLikeEmailAddress(trimmed)) return false;
  if (isPlaceholderDisplayName(trimmed)) return false;
  return true;
};

/**
 * Normalizes spacing on an explicit fullName input without deriving from email.
 */
export const sanitizeFullNameInput = (value?: string | null): string => {
  return (value ?? '').trim().replace(/\s+/g, ' ');
};

/**
 * Resolves a user's display name strictly from their Firestore profile's `fullName`
 * (or legacy non-email `name`), falling back to `'User'` (or caller fallback)
 * whenever `fullName` is missing or email-derived.
 */
export const resolveUserDisplayName = (
  user?: UserDisplaySource | null,
  fallback = 'User'
): string => {
  if (!user) return fallback;

  const explicitFullName = sanitizeFullNameInput(user.fullName);
  if (
    explicitFullName &&
    !looksLikeEmailAddress(explicitFullName) &&
    !isPlaceholderDisplayName(explicitFullName)
  ) {
    return explicitFullName;
  }

  const legacyName = sanitizeFullNameInput(user.name);
  if (
    legacyName &&
    !looksLikeEmailAddress(legacyName) &&
    !isPlaceholderDisplayName(legacyName) &&
    !looksEmailDerivedName(legacyName, user.email)
  ) {
    return legacyName;
  }

  return fallback;
};

/**
 * Checks whether a denormalized snapshot name (e.g. stored on an old message or log)
 * is safe to display when no `/users/{uid}` document is available yet.
 */
export const isValidSnapshotDisplayName = (
  snapshotName?: string | null,
  email?: string | null
): boolean => {
  const trimmed = sanitizeFullNameInput(snapshotName);
  if (!trimmed) return false;
  if (looksLikeEmailAddress(trimmed)) return false;
  if (isPlaceholderDisplayName(trimmed)) return false;
  if (looksEmailDerivedName(trimmed, email)) return false;
  return true;
};

const lookupUserInSource = (
  uid: string,
  usersSource?:
    | Map<string, UserDisplaySource>
    | Record<string, UserDisplaySource>
    | Array<UserDisplaySource>
    | null
): UserDisplaySource | undefined => {
  if (!uid || !usersSource) return undefined;
  if (usersSource instanceof Map) {
    return usersSource.get(uid);
  }
  if (Array.isArray(usersSource)) {
    return usersSource.find(item => item?.id === uid);
  }
  return usersSource[uid];
};

/**
 * Resolves a display name by Firebase UID using the live `/users/{uid}` profile first.
 * Rejects email addresses, email-derived usernames, and `'Anonymous'` snapshots.
 */
export const resolveNameByUid = (
  uid?: string | null,
  usersSource?:
    | Map<string, UserDisplaySource>
    | Record<string, UserDisplaySource>
    | Array<UserDisplaySource>
    | null,
  snapshotName?: string | null,
  fallback = 'User'
): string => {
  const cleanUid = (uid ?? '').trim();
  const profile = cleanUid ? lookupUserInSource(cleanUid, usersSource) : undefined;

  if (profile) {
    const resolvedFromProfile = resolveUserDisplayName(profile, '');
    if (resolvedFromProfile) {
      return resolvedFromProfile;
    }
    return fallback;
  }

  if (isValidSnapshotDisplayName(snapshotName)) {
    return sanitizeFullNameInput(snapshotName);
  }

  return fallback;
};

/**
 * Returns true if an existing user profile lacks a genuine fullName (e.g. legacy
 * record where `name` was derived from email) and should prompt for correction.
 */
export const needsFullNameCorrection = (user?: UserDisplaySource | null): boolean => {
  if (!user) return false;
  return resolveUserDisplayName(user, '') === '';
};

/**
 * Extracts 1-2 uppercase initials from a resolved display name (never an email).
 */
export const getDisplayNameInitials = (displayName?: string | null, fallbackInitial = 'U'): string => {
  const safeName = sanitizeFullNameInput(displayName);
  if (!safeName || looksLikeEmailAddress(safeName) || isPlaceholderDisplayName(safeName)) {
    return fallbackInitial;
  }
  const parts = safeName.split(' ').filter(Boolean);
  if (parts.length === 0) return fallbackInitial;
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase() || fallbackInitial;
};

/**
 * Checks whether a search query matches the user's resolved display name, fullName, or name.
 */
export const matchesUserDisplayNameQuery = (
  user: UserDisplaySource | null | undefined,
  normalizedLowerQuery: string
): boolean => {
  if (!normalizedLowerQuery) return true;
  if (!user) return false;
  const resolved = resolveUserDisplayName(user, '').toLowerCase();
  const fullName = sanitizeFullNameInput(user.fullName).toLowerCase();
  const rawName = !looksEmailDerivedName(user.name, user.email)
    ? sanitizeFullNameInput(user.name).toLowerCase()
    : '';
  return (
    resolved.includes(normalizedLowerQuery) ||
    fullName.includes(normalizedLowerQuery) ||
    rawName.includes(normalizedLowerQuery)
  );
};

export type UserProfile = User;
