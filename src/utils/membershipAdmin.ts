import { Role } from '../types';

export const isPlainObject = (value: unknown): value is Record<string, any> => {
  if (value === null || typeof value !== 'object') return false;
  if ('_methodName' in value) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/**
 * Recursively removes keys with `undefined` values from plain objects while
 * leaving Firestore FieldValue sentinels (e.g. serverTimestamp()) intact.
 */
export const stripUndefinedDeep = <T>(value: T): T => {
  if (Array.isArray(value)) {
    return value
      .filter(item => item !== undefined)
      .map(item => stripUndefinedDeep(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const cleaned: Record<string, any> = {};
    Object.entries(value).forEach(([key, val]) => {
      if (val !== undefined) {
        cleaned[key] = stripUndefinedDeep(val);
      }
    });
    return cleaned as T;
  }
  return value;
};

/**
 * Runtime guard preventing any `undefined` value from ever reaching Firestore writes.
 */
export const assertNoUndefinedDeep = (value: unknown, path = 'payload'): void => {
  if (value === undefined) {
    throw new Error(`Invalid Firestore write payload: undefined value found at ${path}`);
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoUndefinedDeep(item, `${path}[${index}]`));
    return;
  }
  if (isPlainObject(value)) {
    Object.entries(value).forEach(([key, val]) => {
      assertNoUndefinedDeep(val, `${path}.${key}`);
    });
  }
};

export const toTimestampMillis = (value: unknown): number => {
  if (!value) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof value === 'object' && value !== null) {
    if ('toMillis' in value && typeof (value as any).toMillis === 'function') {
      try {
        const ms = Number((value as any).toMillis());
        return Number.isFinite(ms) ? ms : 0;
      } catch {
        return 0;
      }
    }
    if ('seconds' in value && typeof (value as any).seconds === 'number') {
      const secs = Number((value as any).seconds);
      const nanos = typeof (value as any).nanoseconds === 'number' ? Number((value as any).nanoseconds) : 0;
      return secs * 1000 + Math.floor(nanos / 1_000_000);
    }
  }
  return 0;
};

export const formatMembershipTimestamp = (value: unknown): string => {
  const ms = toTimestampMillis(value);
  if (ms <= 0) return '—';
  return new Date(ms).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export interface MembershipDecisionParams {
  deskId: string;
  uid: string;
  role: Role;
  adminUid: string;
  adminName: string;
  requestedAt?: unknown;
  rejectionReason?: string;
  nowIso: string;
  serverTimestampSentinel: unknown;
}

export interface ExistingMembershipSnapshot {
  memberDocExists: boolean;
  memberStatus?: unknown;
  memberRequestedAt?: unknown;
  userData?: Record<string, any> | null;
  deskData?: Record<string, any> | null;
}

export const buildMembershipApprovalWrites = (
  params: MembershipDecisionParams,
  existing: ExistingMembershipSnapshot
) => {
  if (existing.memberDocExists && existing.memberStatus === 'active') {
    throw new Error('This membership request has already been approved and is active.');
  }

  const resolvedRole: Role =
    params.role === 'faculty' || params.role === 'admin' ? params.role : 'student';
  const cleanAdminName = params.adminName.trim() || 'Administrator';
  const preservedRequestedAt =
    existing.memberRequestedAt ??
    existing.userData?.pendingMembershipRequests?.[params.deskId]?.requestedAt ??
    params.requestedAt ??
    params.nowIso;

  const memberDoc = stripUndefinedDeep({
    deskId: params.deskId,
    uid: params.uid,
    role: resolvedRole,
    status: 'active',
    approvalStatus: 'approved',
    requestedAt: preservedRequestedAt,
    joinedAt: params.serverTimestampSentinel,
    approvedAt: params.serverTimestampSentinel,
    reviewedAt: params.serverTimestampSentinel,
    approvedBy: params.adminUid,
    approvedByName: cleanAdminName
  });

  const userData = existing.userData || {};
  const existingReqs = isPlainObject(userData.pendingMembershipRequests)
    ? { ...userData.pendingMembershipRequests }
    : {};
  const existingEntry = isPlainObject(existingReqs[params.deskId])
    ? { ...existingReqs[params.deskId] }
    : {};

  delete existingEntry.rejectionReason;
  existingReqs[params.deskId] = stripUndefinedDeep({
    ...existingEntry,
    requestId: existingEntry.requestId || `req_${params.deskId}_${params.uid}`,
    deskId: params.deskId,
    uid: params.uid,
    role: resolvedRole,
    status: 'approved',
    requestedAt: typeof preservedRequestedAt === 'string' ? preservedRequestedAt : params.nowIso,
    reviewedAt: params.nowIso,
    reviewedBy: params.adminUid
  });

  const pendingDeskRequestIds = Array.isArray(userData.pendingDeskRequestIds)
    ? userData.pendingDeskRequestIds.map(String).filter(id => id !== params.deskId)
    : [];
  const rejectedDeskRequestIds = Array.isArray(userData.rejectedDeskRequestIds)
    ? userData.rejectedDeskRequestIds.map(String).filter(id => id !== params.deskId)
    : [];
  const joinedDeskIds = Array.from(
    new Set([
      ...(Array.isArray(userData.joinedDeskIds) ? userData.joinedDeskIds.map(String) : []),
      params.deskId
    ])
  );

  const userUpdate = stripUndefinedDeep({
    deskJoined: true,
    joinedDeskIds,
    pendingDeskRequestIds,
    rejectedDeskRequestIds,
    pendingMembershipRequests: existingReqs,
    updatedAt: params.nowIso
  });

  const deskData = existing.deskData || {};
  const nextPendingRequests = Array.isArray(deskData.pendingRequests)
    ? deskData.pendingRequests.map(String).filter(id => id !== params.uid)
    : [];
  const nextMembers = Array.from(
    new Set([
      ...(Array.isArray(deskData.members) ? deskData.members.map(String) : []),
      params.uid
    ])
  );

  const deskUpdate = stripUndefinedDeep({
    pendingRequests: nextPendingRequests,
    members: nextMembers,
    updatedAt: params.nowIso,
    updatedBy: params.adminUid
  });

  assertNoUndefinedDeep(memberDoc, 'deskMembers');
  assertNoUndefinedDeep(userUpdate, 'users');
  assertNoUndefinedDeep(deskUpdate, 'desks');

  return { memberDoc, userUpdate, deskUpdate };
};

export const buildMembershipRejectionWrites = (
  params: MembershipDecisionParams,
  existing: ExistingMembershipSnapshot
) => {
  const userReqStatus = existing.userData?.pendingMembershipRequests?.[params.deskId]?.status;
  const isAlreadyRejectedInMember = existing.memberDocExists && existing.memberStatus === 'rejected';
  const isAlreadyRejectedInUser =
    !existing.memberDocExists &&
    userReqStatus === 'rejected' &&
    !(Array.isArray(existing.userData?.pendingDeskRequestIds) &&
      existing.userData!.pendingDeskRequestIds.includes(params.deskId));

  if (isAlreadyRejectedInMember || isAlreadyRejectedInUser) {
    throw new Error('This membership request has already been rejected.');
  }

  const resolvedRole: Role =
    params.role === 'faculty' || params.role === 'admin' ? params.role : 'student';
  const cleanAdminName = params.adminName.trim() || 'Administrator';
  const cleanReason = (params.rejectionReason || '').trim();
  const preservedRequestedAt =
    existing.memberRequestedAt ??
    existing.userData?.pendingMembershipRequests?.[params.deskId]?.requestedAt ??
    params.requestedAt ??
    params.nowIso;

  // CRITICAL: Rejection must NEVER set joinedAt (not even undefined or null).
  const memberDoc = stripUndefinedDeep({
    deskId: params.deskId,
    uid: params.uid,
    role: resolvedRole,
    status: 'rejected',
    approvalStatus: 'rejected',
    requestedAt: preservedRequestedAt,
    rejectedAt: params.serverTimestampSentinel,
    reviewedAt: params.serverTimestampSentinel,
    rejectedBy: params.adminUid,
    rejectedByName: cleanAdminName,
    ...(cleanReason ? { rejectionReason: cleanReason } : {})
  });

  const userData = existing.userData || {};
  const existingReqs = isPlainObject(userData.pendingMembershipRequests)
    ? { ...userData.pendingMembershipRequests }
    : {};
  const existingEntry = isPlainObject(existingReqs[params.deskId])
    ? { ...existingReqs[params.deskId] }
    : {};

  existingReqs[params.deskId] = stripUndefinedDeep({
    ...existingEntry,
    requestId: existingEntry.requestId || `req_${params.deskId}_${params.uid}`,
    deskId: params.deskId,
    uid: params.uid,
    role: resolvedRole,
    status: 'rejected',
    requestedAt: typeof preservedRequestedAt === 'string' ? preservedRequestedAt : params.nowIso,
    reviewedAt: params.nowIso,
    reviewedBy: params.adminUid,
    ...(cleanReason ? { rejectionReason: cleanReason } : {})
  });

  const pendingDeskRequestIds = Array.isArray(userData.pendingDeskRequestIds)
    ? userData.pendingDeskRequestIds.map(String).filter(id => id !== params.deskId)
    : [];
  const rejectedDeskRequestIds = Array.from(
    new Set([
      ...(Array.isArray(userData.rejectedDeskRequestIds) ? userData.rejectedDeskRequestIds.map(String) : []),
      params.deskId
    ])
  );
  const joinedDeskIds = Array.isArray(userData.joinedDeskIds)
    ? userData.joinedDeskIds.map(String).filter(id => id !== params.deskId)
    : [];

  const userUpdate = stripUndefinedDeep({
    joinedDeskIds,
    pendingDeskRequestIds,
    rejectedDeskRequestIds,
    pendingMembershipRequests: existingReqs,
    updatedAt: params.nowIso
  });

  const deskData = existing.deskData || {};
  const nextPendingRequests = Array.isArray(deskData.pendingRequests)
    ? deskData.pendingRequests.map(String).filter(id => id !== params.uid)
    : [];
  const nextMembers = Array.isArray(deskData.members)
    ? deskData.members.map(String).filter(id => id !== params.uid)
    : [];

  const deskUpdate = stripUndefinedDeep({
    pendingRequests: nextPendingRequests,
    members: nextMembers,
    updatedAt: params.nowIso,
    updatedBy: params.adminUid
  });

  assertNoUndefinedDeep(memberDoc, 'deskMembers');
  assertNoUndefinedDeep(userUpdate, 'users');
  assertNoUndefinedDeep(deskUpdate, 'desks');

  return { memberDoc, userUpdate, deskUpdate };
};
