import { ActivityLogItem, GroupTeam, User } from '../types';
import { stripUndefinedDeep } from './membershipAdmin';

export type AnalyticsDateRange = 'all' | '7days' | '30days';

export interface UserRestrictionsInput {
  deskJoinRestricted: boolean;
  messagingRestricted: boolean;
  restrictionReason?: string;
}

export interface UserGovernanceInput {
  adminUid: string;
  nowIso: string;
  accountStatus?: 'active' | 'deactivated';
  restrictions?: UserRestrictionsInput;
}

export const isUserAccountDeactivated = (user?: Partial<User> | null): boolean => {
  if (!user) return false;
  return user.accountStatus === 'deactivated' || user.isDisabled === true || user.isDeleted === true;
};

export const buildUserGovernanceUpdate = (input: UserGovernanceInput): Record<string, any> => {
  const payload: Record<string, any> = {
    updatedAt: input.nowIso
  };

  if (input.accountStatus === 'deactivated') {
    payload.accountStatus = 'deactivated';
    payload.isDisabled = true;
    payload.deactivatedAt = input.nowIso;
    payload.deactivatedBy = input.adminUid;
  } else if (input.accountStatus === 'active') {
    payload.accountStatus = 'active';
    payload.isDisabled = false;
    payload.deactivatedAt = null;
    payload.deactivatedBy = null;
  }

  if (input.restrictions) {
    const cleanReason = (input.restrictions.restrictionReason || '').trim();
    const hasRestriction =
      Boolean(input.restrictions.deskJoinRestricted) || Boolean(input.restrictions.messagingRestricted);

    payload.restrictions = hasRestriction
      ? stripUndefinedDeep({
          deskJoinRestricted: Boolean(input.restrictions.deskJoinRestricted),
          messagingRestricted: Boolean(input.restrictions.messagingRestricted),
          ...(cleanReason ? { restrictionReason: cleanReason } : {}),
          restrictedAt: input.nowIso,
          restrictedBy: input.adminUid
        })
      : {
          deskJoinRestricted: false,
          messagingRestricted: false,
          restrictedAt: input.nowIso,
          restrictedBy: input.adminUid
        };
  }

  return stripUndefinedDeep(payload);
};

const parseIsoOrTimestampMillis = (value: unknown): number | null => {
  if (!value) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof value === 'object' && typeof (value as any).toMillis === 'function') {
    const ms = (value as any).toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
};

export const isWithinDateRange = (
  value: unknown,
  dateRange: AnalyticsDateRange,
  nowMs = Date.now()
): boolean => {
  if (dateRange === 'all') return true;
  const ms = parseIsoOrTimestampMillis(value);
  if (ms === null) return false;
  const windowDays = dateRange === '7days' ? 7 : 30;
  const cutoff = nowMs - windowDays * 24 * 60 * 60 * 1000;
  return ms >= cutoff;
};

export interface AnalyticsComputationInput {
  users: User[];
  desks: GroupTeam[];
  memberships: Array<Record<string, any>>;
  activityLogs: ActivityLogItem[];
  dateRange?: AnalyticsDateRange;
  nowMs?: number;
}

export interface AnalyticsComputationResult {
  totalStudents: number;
  totalFaculty: number;
  deactivatedUsers: number;
  restrictedUsers: number;
  totalDesks: number;
  activeDesks: number;
  archivedDesks: number;
  activeMemberships: number;
  pendingMemberships: number;
  rejectedMemberships: number;
  filteredLogsCount: number;
  deskPopularity: Array<{
    id: string;
    name: string;
    category: string;
    membersCount: number;
  }>;
}

export const computeAdminAnalyticsStats = ({
  users,
  desks,
  memberships,
  activityLogs,
  dateRange = 'all',
  nowMs = Date.now()
}: AnalyticsComputationInput): AnalyticsComputationResult => {
  const validUserIds = new Set<string>();
  let totalStudents = 0;
  let totalFaculty = 0;
  let deactivatedUsers = 0;
  let restrictedUsers = 0;

  users.forEach(u => {
    if (u.isDeleted === true || Boolean(u.deletedAt)) return;
    if (u.role === 'admin') return;
    validUserIds.add(u.id);
    if (u.role === 'faculty') totalFaculty += 1;
    else totalStudents += 1;

    if (isUserAccountDeactivated(u)) deactivatedUsers += 1;
    if (u.restrictions?.deskJoinRestricted || u.restrictions?.messagingRestricted) {
      restrictedUsers += 1;
    }
  });

  const nonDeletedDesks = desks.filter(d => d.isDeleted !== true && !d.deletedAt);
  const activeDesks = nonDeletedDesks.filter(
    d => d.status !== 'archived' && d.status !== 'inactive' && d.isActive !== false
  );

  // Deduplicate active desk memberships across /deskMembers and legacy desk.members
  const deskMemberUidMap = new Map<string, Set<string>>();
  const blockedPairs = new Set<string>();
  let activeMembershipsCount = 0;
  let pendingMembershipsCount = 0;
  let rejectedMembershipsCount = 0;

  memberships.forEach(m => {
    const deskId = String(m.deskId || '').trim();
    const uid = String(m.uid || '').trim();
    if (!deskId || !uid) return;

    const pairKey = `${deskId}::${uid}`;
    if (m.status === 'pending') {
      blockedPairs.add(pairKey);
      if (isWithinDateRange(m.requestedAt || m.updatedAt, dateRange, nowMs)) {
        pendingMembershipsCount += 1;
      }
      return;
    }
    if (m.status === 'rejected') {
      blockedPairs.add(pairKey);
      if (isWithinDateRange(m.rejectedAt || m.updatedAt, dateRange, nowMs)) {
        rejectedMembershipsCount += 1;
      }
      return;
    }

    if (!validUserIds.has(uid)) return;
    if (!deskMemberUidMap.has(deskId)) {
      deskMemberUidMap.set(deskId, new Set());
    }
    const set = deskMemberUidMap.get(deskId)!;
    if (!set.has(uid)) {
      set.add(uid);
      if (isWithinDateRange(m.joinedAt || m.approvedAt || m.updatedAt, dateRange, nowMs)) {
        activeMembershipsCount += 1;
      }
    }
  });

  // Also include pending requests stored on user records when not already counted in deskMembers
  users.forEach(u => {
    if (!validUserIds.has(u.id)) return;
    if (u.pendingMembershipRequests && typeof u.pendingMembershipRequests === 'object') {
      Object.entries(u.pendingMembershipRequests).forEach(([deskId, reqVal]: [string, any]) => {
        if (!reqVal || typeof reqVal !== 'object') return;
        const pairKey = `${deskId}::${u.id}`;
        if (blockedPairs.has(pairKey)) return;
        if (reqVal.status === 'pending' && isWithinDateRange(reqVal.requestedAt, dateRange, nowMs)) {
          blockedPairs.add(pairKey);
          pendingMembershipsCount += 1;
        }
      });
    }
  });

  nonDeletedDesks.forEach(desk => {
    if (!Array.isArray(desk.members)) return;
    desk.members.forEach(uid => {
      if (!uid || !validUserIds.has(uid)) return;
      const pairKey = `${desk.id}::${uid}`;
      if (blockedPairs.has(pairKey)) return;
      if (!deskMemberUidMap.has(desk.id)) {
        deskMemberUidMap.set(desk.id, new Set());
      }
      const set = deskMemberUidMap.get(desk.id)!;
      if (!set.has(uid)) {
        set.add(uid);
        if (dateRange === 'all') {
          activeMembershipsCount += 1;
        }
      }
    });
  });

  const filteredLogsCount = activityLogs.filter(log =>
    isWithinDateRange(log.timestamp || (log as any).createdAt, dateRange, nowMs)
  ).length;

  const deskPopularity = nonDeletedDesks
    .map(d => ({
      id: d.id,
      name: d.name,
      category: d.category,
      membersCount: deskMemberUidMap.get(d.id)?.size || 0
    }))
    .sort((a, b) => b.membersCount - a.membersCount || a.name.localeCompare(b.name));

  return {
    totalStudents,
    totalFaculty,
    deactivatedUsers,
    restrictedUsers,
    totalDesks: nonDeletedDesks.length,
    activeDesks: activeDesks.length,
    archivedDesks: desks.length - nonDeletedDesks.length,
    activeMemberships: activeMembershipsCount,
    pendingMemberships: pendingMembershipsCount,
    rejectedMemberships: rejectedMembershipsCount,
    filteredLogsCount,
    deskPopularity
  };
};
