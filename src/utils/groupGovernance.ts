import { GroupTeam, User } from '../types';
import { isUserAccountDeactivated } from './adminGovernance';
import { matchesUserDisplayNameQuery, resolveUserDisplayName } from './userDisplayName';

export const getGroupParentDeskId = (group: Partial<GroupTeam> | null | undefined): string => {
  if (!group) return '';
  return String(group.deskId || group.parentDeskId || '').trim();
};

export const isGroupApproved = (group: Partial<GroupTeam> | null | undefined): boolean => {
  if (!group) return false;
  if (group.groupStatus) {
    return group.groupStatus === 'approved';
  }
  return (group.status as string) !== 'pending' && group.status !== 'archived' && group.status !== 'suspended';
};

export const isGroupArchivedOrSuspended = (group: Partial<GroupTeam> | null | undefined): boolean => {
  if (!group) return true;
  if (group.isDeleted === true || Boolean(group.deletedAt)) return true;
  if (group.isSuspended === true || group.status === 'suspended') return true;
  if (group.status === 'archived' || group.status === 'inactive' || group.isActive === false) return true;
  return false;
};

export const isGroupActiveWorkspace = (group: Partial<GroupTeam> | null | undefined): boolean => {
  return isGroupApproved(group) && !isGroupArchivedOrSuspended(group);
};

export const filterGroupsForDesk = (
  groups: GroupTeam[],
  deskId: string,
  viewerUid: string,
  options?: { includeRejectedForCreator?: boolean; isAdmin?: boolean }
): GroupTeam[] => {
  const cleanDeskId = deskId.trim();
  if (!cleanDeskId) return [];

  return groups.filter(group => {
    const parentId = getGroupParentDeskId(group);
    if (parentId !== cleanDeskId) return false;
    if (group.isDeleted === true || Boolean(group.deletedAt)) return false;
    if (options?.isAdmin) return true;

    const isCreatorOrLeader = Boolean(
      viewerUid && (group.leaderId === viewerUid || group.createdBy === viewerUid)
    );
    const isMember = Boolean(
      viewerUid && Array.isArray(group.members) && group.members.includes(viewerUid)
    );

    if (group.groupStatus === 'rejected') {
      return Boolean(options?.includeRejectedForCreator && isCreatorOrLeader);
    }

    if (group.groupStatus === 'pending') {
      return isCreatorOrLeader;
    }

    if (isGroupArchivedOrSuspended(group)) {
      return isCreatorOrLeader || isMember;
    }

    // Visibility guard: private groups only visible to members/leader/creator
    if (group.visibility === 'private') {
      return isMember || isCreatorOrLeader;
    }

    return true;
  });
};

export const isGroupLeader = (
  group: Partial<GroupTeam> | null | undefined,
  uid: string
): boolean => {
  if (!group || !uid) return false;
  return group.leaderId === uid || (!group.leaderId && group.createdBy === uid);
};

export const isGroupMember = (
  group: Partial<GroupTeam> | null | undefined,
  uid: string
): boolean => {
  if (!group || !uid) return false;
  if (isGroupLeader(group, uid)) return true;
  return Array.isArray(group.members) && group.members.includes(uid);
};

export const canManageGroup = (
  group: Partial<GroupTeam> | null | undefined,
  uid: string,
  isAdmin = false
): boolean => {
  if (!group || !uid) return false;
  return isAdmin || isGroupLeader(group, uid);
};

export const canInviteMembersToGroup = (
  group: Partial<GroupTeam> | null | undefined,
  uid: string,
  isAdmin = false
): boolean => {
  if (!group || !uid) return false;
  if (isGroupArchivedOrSuspended(group)) return false;
  if (!isGroupApproved(group) && !isAdmin && !isGroupLeader(group, uid)) return false;
  if (isAdmin || isGroupLeader(group, uid)) return true;
  return Boolean(group.allowMemberInvites && isGroupMember(group, uid));
};

export const getLeaveGroupError = (
  group: Partial<GroupTeam> | null | undefined,
  uid: string
): string | null => {
  if (!group || !uid) return 'Group information unavailable.';
  if (!isGroupMember(group, uid)) return 'You are not a member of this group.';
  if (isGroupLeader(group, uid)) {
    const otherMembers = (group.members || []).filter(id => id !== uid);
    if (otherMembers.length > 0) {
      return 'As the Group Leader, you must transfer leadership to another member before leaving the group.';
    }
    return 'As the Group Leader and sole member, archive the group in Settings instead of leaving.';
  }
  return null;
};

export const validateLeadershipTransfer = (
  group: Partial<GroupTeam> | null | undefined,
  actorUid: string,
  nextLeaderUid: string,
  isAdmin = false
): string | null => {
  if (!group) return 'Group not found.';
  if (!isAdmin && !isGroupLeader(group, actorUid)) {
    return 'Only the current Group Leader can transfer leadership.';
  }
  if (!nextLeaderUid) return 'Select a target member for leadership transfer.';
  if (nextLeaderUid === group.leaderId) return 'Selected member is already the Group Leader.';
  if (!Array.isArray(group.members) || !group.members.includes(nextLeaderUid)) {
    return 'Leadership can only be transferred to an existing active member of this group.';
  }
  return null;
};

export const getEligibleDeskMembersForGroup = (
  deskMemberUsers: User[],
  existingGroupMemberIds: string[],
  searchTerm = ''
): User[] => {
  const existingSet = new Set(existingGroupMemberIds);
  const query = searchTerm.trim().toLowerCase();

  return deskMemberUsers
    .filter(user => {
      if (!user?.id) return false;
      if (existingSet.has(user.id)) return false;
      if (isUserAccountDeactivated(user)) return false;
      if (!query) return true;

      if (matchesUserDisplayNameQuery(user, query)) return true;

      const haystack = [
        user.department,
        user.regNumber,
        user.employeeId,
        user.designation,
        user.year
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    })
    .sort((a, b) =>
      resolveUserDisplayName(a, 'User').localeCompare(resolveUserDisplayName(b, 'User'))
    );
};

export const isSafeExternalUrl = (value: string | undefined | null): boolean => {
  if (!value || !value.trim()) return true;
  const trimmed = value.trim();
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

export const getGroupChatChannelId = (groupId: string): string => {
  return `group_${groupId.trim()}`;
};

export const normalizeTelPhone = (rawPhone?: string | null): string | null => {
  if (!rawPhone || typeof rawPhone !== 'string') return null;
  const trimmed = rawPhone.trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return null;
  // Reject obvious dummy repeated digits like 0000000000
  if (/^0+$/.test(digits)) return null;

  return hasPlus ? `+${digits}` : digits;
};

export const normalizeWhatsAppUrl = (
  rawWhatsApp?: string | null,
  fallbackPhone?: string | null
): string | null => {
  const candidate = (rawWhatsApp && rawWhatsApp.trim()) || (fallbackPhone && fallbackPhone.trim()) || '';
  if (!candidate) return null;

  const hasPlus = candidate.startsWith('+');
  let digits = candidate.replace(/\D/g, '');
  if (!digits || /^0+$/.test(digits)) return null;

  if (!hasPlus) {
    if (digits.length === 11 && digits.startsWith('0')) {
      digits = `91${digits.slice(1)}`;
    } else if (digits.length === 10) {
      digits = `91${digits}`;
    }
  }

  if (digits.length < 8 || digits.length > 15) return null;
  return `https://wa.me/${digits}`;
};
