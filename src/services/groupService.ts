import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  Unsubscribe
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  GroupActivityItem,
  GroupAnnouncement,
  GroupProject,
  GroupTeam,
  Role,
  User
} from '../types';
import { assertNoUndefinedDeep, stripUndefinedDeep } from '../utils/membershipAdmin';
import {
  getGroupParentDeskId,
  getLeaveGroupError,
  isGroupApproved,
  isGroupArchivedOrSuspended,
  isGroupLeader,
  isSafeExternalUrl,
  validateLeadershipTransfer
} from '../utils/groupGovernance';
import { membershipService } from './membershipService';
import type { MemberAvailabilityRecord, RawTimetableRecord } from './availabilityService';
import type { PresenceHeartbeatDoc } from './presenceService';
import { OperationType, handleFirestoreError } from '../utils/firestoreError';
import { isValidSnapshotDisplayName, sanitizeFullNameInput } from '../utils/userDisplayName';

const resolveActorLabel = (rawName?: string | null, fallback = 'User'): string => {
  return isValidSnapshotDisplayName(rawName) ? sanitizeFullNameInput(rawName) : fallback;
};

const wrapFirestoreMutationError = (
  err: unknown,
  op: OperationType,
  path: string,
  fallbackMessage: string
): never => {
  if (err && typeof err === 'object' && 'code' in err) {
    handleFirestoreError(err, op, path, { fallbackMessage, throwFormatted: true });
  }
  throw err;
};

export interface GroupActor {
  uid: string;
  name: string;
  avatar?: string;
  isAdmin?: boolean;
}

const toTimestampMs = (isoOrAny: unknown): number => {
  if (!isoOrAny) return 0;
  if (typeof isoOrAny === 'number') return isoOrAny;
  if (typeof isoOrAny === 'string') {
    const ms = Date.parse(isoOrAny);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof isoOrAny === 'object' && isoOrAny !== null && 'toMillis' in isoOrAny) {
    try {
      return Number((isoOrAny as any).toMillis()) || 0;
    } catch {
      return 0;
    }
  }
  return 0;
};

export const groupService = {
  async getAllGroups(): Promise<GroupTeam[]> {
    const snap = await getDocs(collection(db, 'groups'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
  },

  async getGroupsByDesk(
    deskId?: string,
    viewerUid?: string,
    isAdmin = false
  ): Promise<GroupTeam[]> {
    if (!deskId) {
      return this.getAllGroups();
    }
    const activeUid = auth.currentUser?.uid || viewerUid || '';
    if (isAdmin || !activeUid) {
      const q = query(collection(db, 'groups'), where('deskId', '==', deskId));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
    }

    const queries = [
      query(collection(db, 'groups'), where('members', 'array-contains', activeUid)),
      query(collection(db, 'groups'), where('leaderId', '==', activeUid)),
      query(collection(db, 'groups'), where('createdBy', '==', activeUid)),
      query(
        collection(db, 'groups'),
        where('deskId', '==', deskId),
        where('visibility', '==', 'desk'),
        where('groupStatus', '==', 'approved'),
        where('status', '==', 'active')
      )
    ];

    const settled = await Promise.allSettled(queries.map(q => getDocs(q)));
    const map = new Map<string, GroupTeam>();
    settled.forEach(res => {
      if (res.status === 'fulfilled') {
        res.value.docs.forEach(d => {
          const item = { id: d.id, ...d.data() } as GroupTeam;
          if (getGroupParentDeskId(item) === deskId) {
            map.set(d.id, item);
          }
        });
      }
    });
    return Array.from(map.values());
  },

  subscribeToGroups(
    onData: (groups: GroupTeam[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    return onSnapshot(
      collection(db, 'groups'),
      snapshot => {
        const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
        onData(list);
      },
      err => {
        const msg = handleFirestoreError(err, OperationType.LIST, 'groups', {
          fallbackMessage: 'Unable to load groups list.'
        });
        onError?.(new Error(msg));
      }
    );
  },

  subscribeToDeskGroups(
    deskId: string,
    onData: (groups: GroupTeam[]) => void,
    onError?: (err: Error) => void,
    options?: { isAdmin?: boolean; viewerUid?: string }
  ): Unsubscribe {
    if (!deskId) {
      onData([]);
      return () => {};
    }

    if (options?.isAdmin) {
      const q = query(collection(db, 'groups'), where('deskId', '==', deskId));
      return onSnapshot(
        q,
        snapshot => {
          const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
          onData(list);
        },
        err => {
          const msg = handleFirestoreError(err, OperationType.LIST, `groups?deskId=${deskId}`, {
            fallbackMessage: 'Unable to load groups for this Desk.'
          });
          onError?.(new Error(msg));
        }
      );
    }

    const activeUid = auth.currentUser?.uid || options?.viewerUid || '';
    if (!activeUid) {
      onData([]);
      return () => {};
    }

    const buckets: Record<'members' | 'leader' | 'creator' | 'discoverable', Map<string, GroupTeam>> = {
      members: new Map(),
      leader: new Map(),
      creator: new Map(),
      discoverable: new Map()
    };
    const settled = new Set<string>();
    const unsubs: Unsubscribe[] = [];
    let closed = false;

    const emitMerged = () => {
      if (closed || settled.size === 0) return;
      const merged = new Map<string, GroupTeam>();
      (['discoverable', 'creator', 'leader', 'members'] as const).forEach(key => {
        buckets[key].forEach((group, id) => {
          if (getGroupParentDeskId(group) === deskId) {
            merged.set(id, group);
          }
        });
      });
      onData(Array.from(merged.values()));
    };

    const attach = (key: keyof typeof buckets, q: ReturnType<typeof query>, pathLabel: string) => {
      const unsub = onSnapshot(
        q,
        snapshot => {
          buckets[key].clear();
          snapshot.docs.forEach(d => {
            buckets[key].set(d.id, { id: d.id, ...(d.data() as object) } as GroupTeam);
          });
          settled.add(key);
          emitMerged();
        },
        err => {
          settled.add(key);
          const msg = handleFirestoreError(err, OperationType.LIST, pathLabel, {
            fallbackMessage: 'Unable to load groups for this Desk.'
          });
          emitMerged();
          onError?.(new Error(msg));
        }
      );
      unsubs.push(unsub);
    };

    attach(
      'members',
      query(collection(db, 'groups'), where('members', 'array-contains', activeUid)),
      `groups?members=${activeUid}`
    );
    attach(
      'leader',
      query(collection(db, 'groups'), where('leaderId', '==', activeUid)),
      `groups?leaderId=${activeUid}`
    );
    attach(
      'creator',
      query(collection(db, 'groups'), where('createdBy', '==', activeUid)),
      `groups?createdBy=${activeUid}`
    );
    attach(
      'discoverable',
      query(
        collection(db, 'groups'),
        where('deskId', '==', deskId),
        where('visibility', '==', 'desk'),
        where('groupStatus', '==', 'approved'),
        where('status', '==', 'active')
      ),
      `groups?deskId=${deskId}&visibility=desk&groupStatus=approved&status=active`
    );

    return () => {
      closed = true;
      unsubs.forEach(u => u());
    };
  },

  subscribeToGroupById(
    groupId: string,
    onData: (group: GroupTeam | null) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    if (!groupId) {
      onData(null);
      return () => {};
    }
    return onSnapshot(
      doc(db, 'groups', groupId),
      snapshot => {
        if (!snapshot.exists()) {
          onData(null);
          return;
        }
        onData({ id: snapshot.id, ...snapshot.data() } as GroupTeam);
      },
      err => {
        const msg = handleFirestoreError(err, OperationType.GET, `groups/${groupId}`, {
          fallbackMessage: 'Unable to load this group workspace.'
        });
        onError?.(new Error(msg));
      }
    );
  },

  async logGroupActivity(params: {
    groupId: string;
    deskId: string;
    action: string;
    detail: string;
    category: GroupActivityItem['category'];
    actor: GroupActor;
    targetUid?: string;
  }): Promise<void> {
    const now = new Date().toISOString();
    const activeUid = auth.currentUser?.uid || params.actor.uid;
    const payload = stripUndefinedDeep({
      groupId: params.groupId,
      deskId: params.deskId,
      action: params.action,
      detail: params.detail,
      category: params.category,
      actorUid: activeUid,
      actorName: resolveActorLabel(params.actor.name, 'User'),
      actorAvatar: params.actor.avatar || '',
      targetUid: params.targetUid,
      createdAt: now
    });
    assertNoUndefinedDeep(payload, 'groupActivity');
    try {
      await addDoc(collection(db, 'groups', params.groupId, 'activity'), payload);
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.CREATE,
        `groups/${params.groupId}/activity`,
        'Unable to record group activity.'
      );
    }
  },

  async createGroup(
    group: GroupTeam,
    creatorUid: string,
    actor?: Partial<GroupActor>
  ): Promise<void> {
    const activeUid = auth.currentUser?.uid || creatorUid;
    if (!activeUid) {
      throw new Error('Authentication required to create a group.');
    }

    const parentDeskId = getGroupParentDeskId(group);
    if (!parentDeskId) {
      throw new Error('Every group must belong to an official parent Desk.');
    }

    if (!actor?.isAdmin) {
      const hasDeskMembership = await membershipService.checkActiveMembershipStrict(
        parentDeskId,
        activeUid
      );
      if (!hasDeskMembership) {
        throw new Error('You must be an active member of this Desk before creating a group inside it.');
      }
    }

    const trimmedName = (group.name || '').trim();
    if (!trimmedName) {
      throw new Error('Group name is required.');
    }

    if (group.avatar && !isSafeExternalUrl(group.avatar)) {
      throw new Error('Group image URL must start with https:// or /.');
    }
    if (group.coverImage && !isSafeExternalUrl(group.coverImage)) {
      throw new Error('Group cover image URL must start with https:// or /.');
    }

    const now = new Date().toISOString();
    const payload = stripUndefinedDeep({
      ...group,
      name: trimmedName,
      description: (group.description || '').trim(),
      purpose: (group.purpose || '').trim(),
      room: (group.room || '').trim(),
      meetingTime: (group.meetingTime || '').trim(),
      deskId: parentDeskId,
      parentDeskId,
      createdBy: activeUid,
      leaderId: activeUid,
      groupStatus: 'pending',
      status: 'active',
      isActive: true,
      isSuspended: false,
      isDeleted: false,
      allowMemberInvites: Boolean(group.allowMemberInvites),
      visibility: group.visibility || 'desk',
      joiningPolicy: group.joiningPolicy || 'approval',
      members: [activeUid],
      membersCount: 1,
      avatar: (group.avatar || '').trim(),
      avatarPublicId: (group.avatarPublicId || '').trim(),
      coverImage: (group.coverImage || '').trim(),
      coverImagePublicId: (group.coverImagePublicId || '').trim(),
      createdAt: now,
      updatedAt: now,
      updatedBy: activeUid
    });

    assertNoUndefinedDeep(payload, 'groups.createGroup');
    try {
      await setDoc(doc(db, 'groups', group.id), payload);
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.CREATE,
        `groups/${group.id}`,
        'Unable to create group request.'
      );
    }

    try {
      await this.logGroupActivity({
        groupId: group.id,
        deskId: parentDeskId,
        action: 'Created Group',
        detail: `Submitted "${trimmedName}" for administrator approval.`,
        category: 'governance',
        actor: {
          uid: activeUid,
          name: resolveActorLabel(actor?.name, 'User'),
          avatar: actor?.avatar || ''
        }
      });
    } catch (logErr) {
      console.warn('Unable to write initial group activity log:', logErr);
    }
  },

  async updateGroup(
    groupId: string,
    fields: Partial<GroupTeam>,
    actor?: GroupActor
  ): Promise<void> {
    if (fields.avatar !== undefined && fields.avatar && !isSafeExternalUrl(fields.avatar)) {
      throw new Error('Group image URL must start with https:// or /.');
    }
    if (
      fields.coverImage !== undefined &&
      fields.coverImage &&
      !isSafeExternalUrl(fields.coverImage)
    ) {
      throw new Error('Group cover image URL must start with https:// or /.');
    }

    const activeUid = auth.currentUser?.uid || actor?.uid || '';
    const now = new Date().toISOString();

    const safeUpdates = stripUndefinedDeep({
      ...fields,
      updatedAt: now,
      ...(activeUid ? { updatedBy: activeUid } : {})
    });
    assertNoUndefinedDeep(safeUpdates, 'groups.updateGroup');

    try {
      await updateDoc(doc(db, 'groups', groupId), safeUpdates);
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.UPDATE,
        `groups/${groupId}`,
        'Unable to save group settings.'
      );
    }

    if (actor) {
      try {
        const snap = await getDoc(doc(db, 'groups', groupId));
        const deskId = snap.exists() ? getGroupParentDeskId(snap.data() as GroupTeam) : '';
        await this.logGroupActivity({
          groupId,
          deskId,
          action: 'Updated Group Settings',
          detail: 'Updated group profile or workspace permissions.',
          category: 'settings',
          actor
        });
      } catch (err) {
        console.warn('Unable to log group update activity:', err);
      }
    }
  },

  async getParentDeskMemberUsers(deskId: string): Promise<User[]> {
    if (!deskId) return [];

    const [deskMemberUids, deskSnap] = await Promise.all([
      membershipService.getDeskMembers(deskId),
      getDoc(doc(db, 'desks', deskId))
    ]);

    const uidSet = new Set<string>(deskMemberUids);
    if (deskSnap.exists()) {
      const deskData = deskSnap.data() as GroupTeam;
      if (deskData.leaderId) uidSet.add(deskData.leaderId);
      if (Array.isArray(deskData.members)) {
        deskData.members.forEach(uid => {
          if (uid) uidSet.add(String(uid));
        });
      }
    }

    const uids = Array.from(uidSet);
    if (uids.length === 0) return [];

    const snapshots = await Promise.all(
      uids.map(async uid => {
        try {
          const userSnap = await getDoc(doc(db, 'users', uid));
          if (!userSnap.exists()) return null;
          return { ...(userSnap.data() as User), id: userSnap.id };
        } catch {
          return null;
        }
      })
    );

    return snapshots.filter((u): u is User => Boolean(u && !u.isDeleted));
  },

  async addMembersToGroup(params: {
    groupId: string;
    candidateUids: string[];
    actor: GroupActor;
  }): Promise<{ addedCount: number; skippedCount: number }> {
    const activeUid = auth.currentUser?.uid || params.actor.uid;
    if (!activeUid) {
      throw new Error('Authentication required to add members.');
    }

    const uniqueCandidates = Array.from(new Set(params.candidateUids.map(String).filter(Boolean)));
    if (uniqueCandidates.length === 0) {
      throw new Error('Select at least one Desk member to add.');
    }

    const groupSnapBefore = await getDoc(doc(db, 'groups', params.groupId));
    if (!groupSnapBefore.exists()) {
      throw new Error('Group not found.');
    }
    const existingGroup = { id: groupSnapBefore.id, ...groupSnapBefore.data() } as GroupTeam;
    const deskId = getGroupParentDeskId(existingGroup);
    if (!deskId) {
      throw new Error('Group is missing its parent Desk reference.');
    }

    // Verify all candidates are active members of the parent Desk
    const activeDeskUids = new Set(await membershipService.getDeskMembers(deskId));
    const deskSnap = await getDoc(doc(db, 'desks', deskId));
    if (deskSnap.exists()) {
      const d = deskSnap.data() as GroupTeam;
      if (d.leaderId) activeDeskUids.add(d.leaderId);
      if (Array.isArray(d.members)) {
        d.members.forEach(uid => activeDeskUids.add(String(uid)));
      }
    }

    const eligibleToAdd = uniqueCandidates.filter(uid => activeDeskUids.has(uid));
    if (eligibleToAdd.length === 0) {
      throw new Error('Only active members of this parent Desk can be added to the group.');
    }

    const now = new Date().toISOString();
    let actuallyAdded: string[] = [];

    try {
      await runTransaction(db, async tx => {
        const groupRef = doc(db, 'groups', params.groupId);
        const snap = await tx.get(groupRef);
        if (!snap.exists()) {
          throw new Error('Group not found.');
        }
        const data = snap.data() as GroupTeam;
        const leaderMatch = isGroupLeader(data, activeUid);
        const canInvite =
          Boolean(params.actor.isAdmin) ||
          leaderMatch ||
          (Boolean(data.allowMemberInvites) &&
            Array.isArray(data.members) &&
            data.members.includes(activeUid));

        if (!canInvite) {
          throw new Error('Only the Group Leader can add members to this group.');
        }
        if (isGroupArchivedOrSuspended(data)) {
          throw new Error('Archived or suspended groups cannot add members.');
        }

        const currentMembers = Array.isArray(data.members) ? data.members.map(String) : [];
        const currentSet = new Set(currentMembers);
        actuallyAdded = eligibleToAdd.filter(uid => !currentSet.has(uid));
        if (actuallyAdded.length === 0) {
          return;
        }

        const nextMembers = [...currentMembers, ...actuallyAdded];
        const nextPending = Array.isArray(data.pendingRequests)
          ? data.pendingRequests.filter(id => !actuallyAdded.includes(String(id)))
          : [];

        const updatePayload = stripUndefinedDeep({
          members: nextMembers,
          membersCount: nextMembers.length,
          pendingRequests: nextPending,
          updatedAt: now,
          updatedBy: activeUid
        });
        assertNoUndefinedDeep(updatePayload, 'groups.addMembersToGroup');
        tx.update(groupRef, updatePayload);
      });
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.UPDATE,
        `groups/${params.groupId}`,
        'Unable to add selected members to this group.'
      );
    }

    if (actuallyAdded.length > 0) {
      try {
        await this.logGroupActivity({
          groupId: params.groupId,
          deskId,
          action: 'Added Group Members',
          detail: `${resolveActorLabel(params.actor.name, 'User')} added ${actuallyAdded.length} member${
            actuallyAdded.length === 1 ? '' : 's'
          } from the parent Desk.`,
          category: 'member',
          actor: params.actor
        });
      } catch (err) {
        console.warn('Unable to write group member add log:', err);
      }
    }

    return {
      addedCount: actuallyAdded.length,
      skippedCount: uniqueCandidates.length - actuallyAdded.length
    };
  },

  async removeMemberFromGroup(params: {
    groupId: string;
    targetUid: string;
    targetName: string;
    actor: GroupActor;
  }): Promise<void> {
    const activeUid = auth.currentUser?.uid || params.actor.uid;
    if (!activeUid) {
      throw new Error('Authentication required to remove members.');
    }

    let deskId = '';
    const now = new Date().toISOString();

    try {
      await runTransaction(db, async tx => {
        const groupRef = doc(db, 'groups', params.groupId);
        const snap = await tx.get(groupRef);
        if (!snap.exists()) {
          throw new Error('Group not found.');
        }
        const data = snap.data() as GroupTeam;
        deskId = getGroupParentDeskId(data);

        if (!params.actor.isAdmin && !isGroupLeader(data, activeUid)) {
          throw new Error('Only the Group Leader or an Administrator can remove group members.');
        }
        if (params.targetUid === data.leaderId) {
          throw new Error('Cannot remove the Group Leader. Transfer leadership first.');
        }

        const currentMembers = Array.isArray(data.members) ? data.members.map(String) : [];
        if (!currentMembers.includes(params.targetUid)) {
          throw new Error('This user is not currently a member of the group.');
        }

        const nextMembers = currentMembers.filter(id => id !== params.targetUid);
        const payload = stripUndefinedDeep({
          members: nextMembers,
          membersCount: nextMembers.length,
          updatedAt: now,
          updatedBy: activeUid
        });
        assertNoUndefinedDeep(payload, 'groups.removeMemberFromGroup');
        tx.update(groupRef, payload);
      });
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.UPDATE,
        `groups/${params.groupId}`,
        'Unable to remove member from this group.'
      );
    }

    try {
      await this.logGroupActivity({
        groupId: params.groupId,
        deskId,
        action: 'Removed Group Member',
        detail: `${resolveActorLabel(params.actor.name, 'User')} removed ${resolveActorLabel(params.targetName, 'User')} from the group.`,
        category: 'member',
        actor: params.actor,
        targetUid: params.targetUid
      });
    } catch (err) {
      console.warn('Unable to log remove member activity:', err);
    }
  },

  async transferGroupLeadership(params: {
    groupId: string;
    nextLeaderUid: string;
    nextLeaderName: string;
    actor: GroupActor;
  }): Promise<void> {
    const activeUid = auth.currentUser?.uid || params.actor.uid;
    if (!activeUid) {
      throw new Error('Authentication required to transfer leadership.');
    }

    let deskId = '';
    const now = new Date().toISOString();

    try {
      await runTransaction(db, async tx => {
        const groupRef = doc(db, 'groups', params.groupId);
        const snap = await tx.get(groupRef);
        if (!snap.exists()) {
          throw new Error('Group not found.');
        }
        const data = { id: snap.id, ...snap.data() } as GroupTeam;
        deskId = getGroupParentDeskId(data);

        const errMsg = validateLeadershipTransfer(
          data,
          activeUid,
          params.nextLeaderUid,
          params.actor.isAdmin
        );
        if (errMsg) {
          throw new Error(errMsg);
        }

        const payload = stripUndefinedDeep({
          leaderId: params.nextLeaderUid,
          updatedAt: now,
          updatedBy: activeUid
        });
        assertNoUndefinedDeep(payload, 'groups.transferGroupLeadership');
        tx.update(groupRef, payload);
      });
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.UPDATE,
        `groups/${params.groupId}`,
        'Unable to transfer group leadership.'
      );
    }

    try {
      await this.logGroupActivity({
        groupId: params.groupId,
        deskId,
        action: 'Transferred Leadership',
        detail: `${resolveActorLabel(params.actor.name, 'User')} transferred Group Leader role to ${resolveActorLabel(
          params.nextLeaderName,
          'User'
        )}.`,
        category: 'leadership',
        actor: params.actor,
        targetUid: params.nextLeaderUid
      });
    } catch (err) {
      console.warn('Unable to log leadership transfer:', err);
    }
  },

  async archiveGroup(params: {
    groupId: string;
    actor: GroupActor;
  }): Promise<void> {
    const activeUid = auth.currentUser?.uid || params.actor.uid;
    const now = new Date().toISOString();
    let deskId = '';

    try {
      await runTransaction(db, async tx => {
        const groupRef = doc(db, 'groups', params.groupId);
        const snap = await tx.get(groupRef);
        if (!snap.exists()) {
          throw new Error('Group not found.');
        }
        const data = snap.data() as GroupTeam;
        deskId = getGroupParentDeskId(data);

        if (!params.actor.isAdmin && !isGroupLeader(data, activeUid)) {
          throw new Error('Only the Group Leader or an Administrator can archive this group.');
        }

        const payload = stripUndefinedDeep({
          status: 'archived',
          isActive: false,
          archivedAt: now,
          archivedBy: activeUid,
          updatedAt: now,
          updatedBy: activeUid
        });
        assertNoUndefinedDeep(payload, 'groups.archiveGroup');
        tx.update(groupRef, payload);
      });
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.UPDATE,
        `groups/${params.groupId}`,
        'Unable to archive group.'
      );
    }

    try {
      await this.logGroupActivity({
        groupId: params.groupId,
        deskId,
        action: 'Archived Group',
        detail: `${resolveActorLabel(params.actor.name, 'User')} archived this group.`,
        category: 'governance',
        actor: params.actor
      });
    } catch (err) {
      console.warn('Unable to log archive activity:', err);
    }
  },

  async joinGroup(groupId: string, userId: string, actor?: GroupActor): Promise<void> {
    const activeUid = auth.currentUser?.uid || userId;
    if (!activeUid || activeUid !== userId) {
      throw new Error('Authentication mismatch while joining group.');
    }

    const groupSnap = await getDoc(doc(db, 'groups', groupId));
    if (!groupSnap.exists()) {
      throw new Error('Group not found.');
    }
    const existing = { id: groupSnap.id, ...groupSnap.data() } as GroupTeam;
    const deskId = getGroupParentDeskId(existing);

    if (!isGroupApproved(existing) || isGroupArchivedOrSuspended(existing)) {
      throw new Error('This group is not currently accepting new members.');
    }
    if ((existing.joiningPolicy || 'open') !== 'open') {
      throw new Error('This group requires the Group Leader to add you.');
    }

    const inParentDesk = await membershipService.checkActiveMembershipStrict(deskId, activeUid);
    if (!inParentDesk) {
      throw new Error('You must be an active member of the parent Desk before joining this group.');
    }

    const now = new Date().toISOString();
    let joined = false;

    try {
      await runTransaction(db, async tx => {
        const groupRef = doc(db, 'groups', groupId);
        const snap = await tx.get(groupRef);
        if (!snap.exists()) throw new Error('Group not found.');
        const data = snap.data() as GroupTeam;
        const currentMembers = Array.isArray(data.members) ? data.members.map(String) : [];
        if (!currentMembers.includes(activeUid)) {
          joined = true;
          const updated = [...currentMembers, activeUid];
          tx.update(groupRef, {
            members: updated,
            membersCount: updated.length,
            updatedAt: now,
            updatedBy: activeUid
          });
        }
      });
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.UPDATE,
        `groups/${groupId}`,
        'Unable to join this group.'
      );
    }

    if (joined) {
      try {
        await this.logGroupActivity({
          groupId,
          deskId,
          action: 'Member Joined Group',
          detail: `${resolveActorLabel(actor?.name, 'User')} joined the group.`,
          category: 'member',
          actor: actor
            ? { ...actor, name: resolveActorLabel(actor.name, 'User') }
            : { uid: activeUid, name: 'User' }
        });
      } catch (err) {
        console.warn('Unable to log join group activity:', err);
      }
    }
  },

  async leaveGroup(groupId: string, userId: string, actor?: GroupActor): Promise<void> {
    const activeUid = auth.currentUser?.uid || userId;
    if (!activeUid || activeUid !== userId) {
      throw new Error('Authentication mismatch while leaving group.');
    }

    const now = new Date().toISOString();

    try {
      await runTransaction(db, async tx => {
        const groupRef = doc(db, 'groups', groupId);
        const snap = await tx.get(groupRef);
        if (!snap.exists()) {
          throw new Error('Group not found.');
        }
        const data = { id: snap.id, ...snap.data() } as GroupTeam;
        const deskId = getGroupParentDeskId(data);

        const leaveErr = getLeaveGroupError(data, activeUid);
        if (leaveErr) {
          throw new Error(leaveErr);
        }

        const currentMembers = Array.isArray(data.members) ? data.members.map(String) : [];
        const updated = currentMembers.filter(id => id !== activeUid);

        // Log departure atomically inside the same transaction while pre-commit rule state verifies membership
        const activityRef = doc(collection(db, 'groups', groupId, 'activity'));
        const activityPayload = stripUndefinedDeep({
          groupId,
          deskId,
          action: 'Member Left Group',
          detail: `${resolveActorLabel(actor?.name, 'User')} left the group.`,
          category: 'member' as const,
          actorUid: activeUid,
          actorName: resolveActorLabel(actor?.name, 'User'),
          actorAvatar: actor?.avatar || '',
          createdAt: now
        });
        assertNoUndefinedDeep(activityPayload, 'groups.leaveGroup.activity');

        tx.update(groupRef, {
          members: updated,
          membersCount: updated.length,
          updatedAt: now,
          updatedBy: activeUid
        });
        tx.set(activityRef, activityPayload);
      });
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.UPDATE,
        `groups/${groupId}`,
        'Unable to leave group.'
      );
    }
  },

  async approveGroup(groupId: string, adminUid: string, adminName = 'Administrator'): Promise<void> {
    const activeAdminUid = auth.currentUser?.uid || adminUid;
    if (!activeAdminUid) {
      throw new Error('Administrator session required to approve group requests.');
    }

    const groupRef = doc(db, 'groups', groupId);
    const snap = await getDoc(groupRef);
    if (!snap.exists()) {
      throw new Error('This sub-group request no longer exists.');
    }
    const existing = snap.data() as GroupTeam;
    if (existing.groupStatus === 'approved' && !isGroupArchivedOrSuspended(existing)) {
      throw new Error('This group has already been approved.');
    }

    const now = new Date().toISOString();
    const cleanName = resolveActorLabel(adminName, 'Administrator');
    await updateDoc(groupRef, {
      groupStatus: 'approved',
      status: 'active',
      isActive: true,
      isSuspended: false,
      suspendedAt: null,
      suspendedBy: null,
      archivedAt: null,
      archivedBy: null,
      approvedBy: activeAdminUid,
      approvedAt: now,
      updatedAt: now,
      updatedBy: activeAdminUid
    });

    await addDoc(collection(db, 'activityLogs'), {
      action: 'Approved Sub-Group',
      target: existing.name || groupId,
      summary: `${cleanName} approved sub-group "${existing.name || groupId}".`,
      actorUid: activeAdminUid,
      userName: cleanName,
      userAvatar: '',
      category: 'group',
      createdAt: now,
      timestamp: now
    });

    try {
      await this.logGroupActivity({
        groupId,
        deskId: getGroupParentDeskId(existing),
        action: 'Approved Group',
        detail: `Administrator ${cleanName} approved "${existing.name || groupId}".`,
        category: 'governance',
        actor: { uid: activeAdminUid, name: cleanName, isAdmin: true }
      });
    } catch (err) {
      console.warn('Unable to log group approval activity:', err);
    }
  },

  async rejectGroup(
    groupId: string,
    reason: string,
    adminUid: string,
    adminName = 'Administrator'
  ): Promise<void> {
    const activeAdminUid = auth.currentUser?.uid || adminUid;
    if (!activeAdminUid) {
      throw new Error('Administrator session required to reject group requests.');
    }

    const cleanReason = reason.trim();
    if (!cleanReason) {
      throw new Error('Please provide a reason for rejecting this group request.');
    }

    const groupRef = doc(db, 'groups', groupId);
    const snap = await getDoc(groupRef);
    if (!snap.exists()) {
      throw new Error('This sub-group request no longer exists.');
    }
    const existing = snap.data() as GroupTeam;
    if (existing.groupStatus === 'rejected') {
      throw new Error('This group has already been rejected.');
    }

    const now = new Date().toISOString();
    const cleanName = resolveActorLabel(adminName, 'Administrator');
    await updateDoc(groupRef, {
      groupStatus: 'rejected',
      status: 'archived',
      isActive: false,
      rejectionReason: cleanReason,
      rejectedBy: activeAdminUid,
      rejectedAt: now,
      updatedAt: now,
      updatedBy: activeAdminUid
    });

    await addDoc(collection(db, 'activityLogs'), {
      action: 'Rejected Sub-Group',
      target: existing.name || groupId,
      summary: `${cleanName} rejected sub-group "${existing.name || groupId}". Reason: ${cleanReason}`,
      actorUid: activeAdminUid,
      userName: cleanName,
      userAvatar: '',
      category: 'group',
      createdAt: now,
      timestamp: now
    });

    try {
      await this.logGroupActivity({
        groupId,
        deskId: getGroupParentDeskId(existing),
        action: 'Rejected Group',
        detail: `Administrator ${cleanName} rejected this group request. Reason: ${cleanReason}`,
        category: 'governance',
        actor: { uid: activeAdminUid, name: cleanName, isAdmin: true }
      });
    } catch (err) {
      console.warn('Unable to log group rejection activity:', err);
    }
  },

  async suspendGroup(
    groupId: string,
    reason: string,
    adminUid: string,
    adminName = 'Administrator'
  ): Promise<void> {
    const activeAdminUid = auth.currentUser?.uid || adminUid;
    if (!activeAdminUid) {
      throw new Error('Administrator session required to suspend a group.');
    }
    const cleanReason = reason.trim() || 'Suspended by administrator.';
    const groupRef = doc(db, 'groups', groupId);
    const snap = await getDoc(groupRef);
    if (!snap.exists()) throw new Error('Group not found.');
    const existing = snap.data() as GroupTeam;
    const now = new Date().toISOString();
    const cleanName = resolveActorLabel(adminName, 'Administrator');

    await updateDoc(groupRef, {
      status: 'suspended',
      isActive: false,
      isSuspended: true,
      suspensionReason: cleanReason,
      suspendedAt: now,
      suspendedBy: activeAdminUid,
      updatedAt: now,
      updatedBy: activeAdminUid
    });

    await addDoc(collection(db, 'activityLogs'), {
      action: 'Suspended Sub-Group',
      target: existing.name || groupId,
      summary: `${cleanName} suspended sub-group "${existing.name || groupId}". Reason: ${cleanReason}`,
      actorUid: activeAdminUid,
      userName: cleanName,
      userAvatar: '',
      category: 'group',
      createdAt: now,
      timestamp: now
    });

    try {
      await this.logGroupActivity({
        groupId,
        deskId: getGroupParentDeskId(existing),
        action: 'Suspended Group',
        detail: `Administrator ${cleanName} suspended this group. Reason: ${cleanReason}`,
        category: 'governance',
        actor: { uid: activeAdminUid, name: cleanName, isAdmin: true }
      });
    } catch {
      // non-fatal
    }
  },

  async reactivateGroup(
    groupId: string,
    adminUid: string,
    adminName = 'Administrator'
  ): Promise<void> {
    const activeAdminUid = auth.currentUser?.uid || adminUid;
    if (!activeAdminUid) {
      throw new Error('Administrator session required to reactivate a group.');
    }
    const groupRef = doc(db, 'groups', groupId);
    const snap = await getDoc(groupRef);
    if (!snap.exists()) throw new Error('Group not found.');
    const existing = snap.data() as GroupTeam;
    const now = new Date().toISOString();
    const cleanName = resolveActorLabel(adminName, 'Administrator');

    await updateDoc(groupRef, {
      groupStatus: 'approved',
      status: 'active',
      isActive: true,
      isSuspended: false,
      suspensionReason: '',
      suspendedAt: null,
      suspendedBy: null,
      archivedAt: null,
      archivedBy: null,
      updatedAt: now,
      updatedBy: activeAdminUid
    });

    await addDoc(collection(db, 'activityLogs'), {
      action: 'Reactivated Sub-Group',
      target: existing.name || groupId,
      summary: `${cleanName} reactivated sub-group "${existing.name || groupId}".`,
      actorUid: activeAdminUid,
      userName: cleanName,
      userAvatar: '',
      category: 'group',
      createdAt: now,
      timestamp: now
    });

    try {
      await this.logGroupActivity({
        groupId,
        deskId: getGroupParentDeskId(existing),
        action: 'Reactivated Group',
        detail: `Administrator ${cleanName} reactivated this group.`,
        category: 'governance',
        actor: { uid: activeAdminUid, name: cleanName, isAdmin: true }
      });
    } catch {
      // non-fatal
    }
  },

  async deleteGroup(groupId: string): Promise<void> {
    await deleteDoc(doc(db, 'groups', groupId));
  },

  // =========================================================================
  // Group Subcollections: Projects, Announcements, & Activity
  // =========================================================================
  subscribeToGroupProjects(
    groupId: string,
    onData: (projects: GroupProject[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    if (!groupId) {
      onData([]);
      return () => {};
    }
    return onSnapshot(
      collection(db, 'groups', groupId, 'projects'),
      snapshot => {
        const list = snapshot.docs
          .map(d => ({ id: d.id, ...d.data() } as GroupProject))
          .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
        onData(list);
      },
      err => {
        const msg = handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/projects`, {
          fallbackMessage: 'Unable to load shared projects.'
        });
        onError?.(new Error(msg));
      }
    );
  },

  async createGroupProject(params: {
    groupId: string;
    deskId: string;
    title: string;
    description: string;
    category: string;
    status?: GroupProject['status'];
    imageUrl?: string;
    resourceUrl?: string;
    resourceLabel?: string;
    actor: GroupActor;
  }): Promise<string> {
    const activeUid = auth.currentUser?.uid || params.actor.uid;
    if (!activeUid) throw new Error('Authentication required.');
    const cleanTitle = params.title.trim();
    const cleanDesc = params.description.trim();
    if (!cleanTitle) throw new Error('Project title is required.');
    if (!cleanDesc) throw new Error('Project description is required.');
    if (params.imageUrl && !isSafeExternalUrl(params.imageUrl)) {
      throw new Error('Project preview image URL must start with https:// or /.');
    }
    if (params.resourceUrl && !isSafeExternalUrl(params.resourceUrl)) {
      throw new Error('Project link must start with https:// or http://.');
    }

    const now = new Date().toISOString();
    const payload = stripUndefinedDeep({
      groupId: params.groupId,
      deskId: params.deskId,
      title: cleanTitle,
      description: cleanDesc,
      category: params.category.trim() || 'Prototype',
      status: params.status || 'active',
      ...(params.imageUrl?.trim() ? { imageUrl: params.imageUrl.trim() } : {}),
      ...(params.resourceUrl?.trim() ? { resourceUrl: params.resourceUrl.trim() } : {}),
      ...(params.resourceLabel?.trim() ? { resourceLabel: params.resourceLabel.trim() } : {}),
      createdBy: activeUid,
      createdByName: resolveActorLabel(params.actor.name, 'User'),
      createdByAvatar: params.actor.avatar || '',
      createdAt: now,
      updatedAt: now
    });
    assertNoUndefinedDeep(payload, 'groups.createGroupProject');

    let createdId = '';
    try {
      const docRef = await addDoc(collection(db, 'groups', params.groupId, 'projects'), payload);
      createdId = docRef.id;
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.CREATE,
        `groups/${params.groupId}/projects`,
        'Unable to share project.'
      );
    }

    try {
      await this.logGroupActivity({
        groupId: params.groupId,
        deskId: params.deskId,
        action: 'Shared New Project',
        detail: `${resolveActorLabel(params.actor.name, 'User')} shared "${cleanTitle}".`,
        category: 'project',
        actor: params.actor
      });
    } catch {
      // non-fatal
    }

    return createdId;
  },

  async updateGroupProject(params: {
    groupId: string;
    deskId: string;
    projectId: string;
    updates: Partial<GroupProject>;
    actor: GroupActor;
  }): Promise<void> {
    if (params.updates.imageUrl && !isSafeExternalUrl(params.updates.imageUrl)) {
      throw new Error('Invalid project image URL.');
    }
    if (params.updates.resourceUrl && !isSafeExternalUrl(params.updates.resourceUrl)) {
      throw new Error('Invalid project resource URL.');
    }
    const now = new Date().toISOString();
    const payload = stripUndefinedDeep({
      ...params.updates,
      updatedAt: now
    });
    assertNoUndefinedDeep(payload, 'groups.updateGroupProject');
    try {
      await updateDoc(doc(db, 'groups', params.groupId, 'projects', params.projectId), payload);
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.UPDATE,
        `groups/${params.groupId}/projects/${params.projectId}`,
        'Unable to update shared project.'
      );
    }

    try {
      await this.logGroupActivity({
        groupId: params.groupId,
        deskId: params.deskId,
        action: 'Updated Shared Project',
        detail: `${resolveActorLabel(params.actor.name, 'User')} updated a shared project.`,
        category: 'project',
        actor: params.actor
      });
    } catch {
      // non-fatal
    }
  },

  async deleteGroupProject(params: {
    groupId: string;
    deskId: string;
    projectId: string;
    projectTitle: string;
    actor: GroupActor;
  }): Promise<void> {
    try {
      await deleteDoc(doc(db, 'groups', params.groupId, 'projects', params.projectId));
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.DELETE,
        `groups/${params.groupId}/projects/${params.projectId}`,
        'Unable to delete shared project.'
      );
    }
    try {
      await this.logGroupActivity({
        groupId: params.groupId,
        deskId: params.deskId,
        action: 'Removed Shared Project',
        detail: `${resolveActorLabel(params.actor.name, 'User')} removed "${params.projectTitle}".`,
        category: 'project',
        actor: params.actor
      });
    } catch {
      // non-fatal
    }
  },

  subscribeToGroupAnnouncements(
    groupId: string,
    onData: (items: GroupAnnouncement[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    if (!groupId) {
      onData([]);
      return () => {};
    }
    return onSnapshot(
      collection(db, 'groups', groupId, 'announcements'),
      snapshot => {
        const list = snapshot.docs
          .map(d => ({ id: d.id, ...d.data() } as GroupAnnouncement))
          .sort((a, b) => {
            if (Boolean(a.pinned) !== Boolean(b.pinned)) {
              return a.pinned ? -1 : 1;
            }
            return toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt);
          });
        onData(list);
      },
      err => {
        const msg = handleFirestoreError(
          err,
          OperationType.LIST,
          `groups/${groupId}/announcements`,
          { fallbackMessage: 'Unable to load group announcements.' }
        );
        onError?.(new Error(msg));
      }
    );
  },

  async createGroupAnnouncement(params: {
    groupId: string;
    deskId: string;
    title: string;
    content: string;
    priority: GroupAnnouncement['priority'];
    pinned?: boolean;
    actor: GroupActor;
  }): Promise<string> {
    const activeUid = auth.currentUser?.uid || params.actor.uid;
    if (!activeUid) throw new Error('Authentication required.');
    const cleanTitle = params.title.trim();
    const cleanContent = params.content.trim();
    if (!cleanTitle) throw new Error('Announcement title is required.');
    if (!cleanContent) throw new Error('Announcement message is required.');

    const now = new Date().toISOString();
    const payload = stripUndefinedDeep({
      groupId: params.groupId,
      deskId: params.deskId,
      title: cleanTitle,
      content: cleanContent,
      priority: params.priority || 'normal',
      pinned: Boolean(params.pinned),
      createdBy: activeUid,
      createdByName: resolveActorLabel(params.actor.name, 'User'),
      createdByAvatar: params.actor.avatar || '',
      createdAt: now,
      updatedAt: now
    });
    assertNoUndefinedDeep(payload, 'groups.createGroupAnnouncement');

    let createdId = '';
    try {
      const ref = await addDoc(collection(db, 'groups', params.groupId, 'announcements'), payload);
      createdId = ref.id;
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.CREATE,
        `groups/${params.groupId}/announcements`,
        'Unable to post group announcement.'
      );
    }

    try {
      await this.logGroupActivity({
        groupId: params.groupId,
        deskId: params.deskId,
        action: 'Posted Announcement',
        detail: `${resolveActorLabel(params.actor.name, 'User')} posted "${cleanTitle}".`,
        category: 'announcement',
        actor: params.actor
      });
    } catch {
      // non-fatal
    }

    return createdId;
  },

  async updateGroupAnnouncement(params: {
    groupId: string;
    deskId: string;
    announcementId: string;
    title: string;
    content: string;
    priority: GroupAnnouncement['priority'];
    pinned?: boolean;
    actor: GroupActor;
  }): Promise<void> {
    const cleanTitle = params.title.trim();
    const cleanContent = params.content.trim();
    if (!cleanTitle) throw new Error('Announcement title is required.');
    if (!cleanContent) throw new Error('Announcement message is required.');

    const now = new Date().toISOString();
    const payload = stripUndefinedDeep({
      title: cleanTitle,
      content: cleanContent,
      priority: params.priority,
      pinned: Boolean(params.pinned),
      updatedAt: now
    });
    assertNoUndefinedDeep(payload, 'groups.updateGroupAnnouncement');

    try {
      await updateDoc(
        doc(db, 'groups', params.groupId, 'announcements', params.announcementId),
        payload
      );
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.UPDATE,
        `groups/${params.groupId}/announcements/${params.announcementId}`,
        'Unable to update group announcement.'
      );
    }

    try {
      await this.logGroupActivity({
        groupId: params.groupId,
        deskId: params.deskId,
        action: 'Updated Announcement',
        detail: `${resolveActorLabel(params.actor.name, 'User')} updated "${cleanTitle}".`,
        category: 'announcement',
        actor: params.actor
      });
    } catch {
      // non-fatal
    }
  },

  async deleteGroupAnnouncement(params: {
    groupId: string;
    deskId: string;
    announcementId: string;
    title: string;
    actor: GroupActor;
  }): Promise<void> {
    try {
      await deleteDoc(doc(db, 'groups', params.groupId, 'announcements', params.announcementId));
    } catch (err) {
      wrapFirestoreMutationError(
        err,
        OperationType.DELETE,
        `groups/${params.groupId}/announcements/${params.announcementId}`,
        'Unable to delete group announcement.'
      );
    }
    try {
      await this.logGroupActivity({
        groupId: params.groupId,
        deskId: params.deskId,
        action: 'Deleted Announcement',
        detail: `${resolveActorLabel(params.actor.name, 'User')} removed announcement "${params.title}".`,
        category: 'announcement',
        actor: params.actor
      });
    } catch {
      // non-fatal
    }
  },

  subscribeToGroupActivity(
    groupId: string,
    onData: (items: GroupActivityItem[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    if (!groupId) {
      onData([]);
      return () => {};
    }
    return onSnapshot(
      collection(db, 'groups', groupId, 'activity'),
      snapshot => {
        const list = snapshot.docs
          .map(d => ({ id: d.id, ...d.data() } as GroupActivityItem))
          .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
        onData(list);
      },
      err => {
        const msg = handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/activity`, {
          fallbackMessage: 'Unable to load group activity feed.'
        });
        onError?.(new Error(msg));
      }
    );
  },

  // Real-time subscription to ONLY current group members' /users/{uid}, /timetables/{uid}, & /presence/{uid}
  subscribeToGroupMembersAvailability(
    memberIds: string[],
    onData: (state: {
      records: MemberAvailabilityRecord[];
      loading: boolean;
      error: string;
    }) => void
  ): Unsubscribe {
    const uniqueIds = Array.from(new Set(memberIds.map(String).filter(Boolean)));
    if (uniqueIds.length === 0) {
      onData({ records: [], loading: false, error: '' });
      return () => {};
    }

    const recordMap = new Map<string, MemberAvailabilityRecord>();
    uniqueIds.forEach(uid => {
      recordMap.set(uid, {
        uid,
        fallbackRole: 'student',
        user: null,
        timetable: null,
        presence: null,
        userLoaded: false,
        timetableLoaded: false,
        presenceLoaded: false,
        userError: null,
        timetableError: null
      });
    });

    const emitState = () => {
      const records = Array.from(recordMap.values());
      const loading = records.some(r => !r.userLoaded || !r.timetableLoaded || !r.presenceLoaded);
      const allUsersFailed =
        !loading &&
        records.length > 0 &&
        records.every(r => Boolean(r.userError) && !r.user);
      const error = allUsersFailed
        ? records.find(r => r.userError)?.userError || 'Unable to load group members.'
        : '';

      onData({ records, loading, error });
    };

    const unsubscribers: Array<() => void> = [];

    uniqueIds.forEach(uid => {
      const unsubUser = onSnapshot(
        doc(db, 'users', uid),
        snap => {
          const prev = recordMap.get(uid);
          if (!prev) return;
          const userData = snap.exists() ? ({ ...snap.data(), id: snap.id } as User) : null;
          recordMap.set(uid, {
            ...prev,
            user: userData,
            fallbackRole: userData?.role || prev.fallbackRole,
            userLoaded: true,
            userError: null
          });
          emitState();
        },
        err => {
          const prev = recordMap.get(uid);
          if (!prev) return;
          recordMap.set(uid, {
            ...prev,
            user: null,
            userLoaded: true,
            userError: err?.message || 'Unable to load member profile.'
          });
          emitState();
        }
      );
      unsubscribers.push(unsubUser);

      const unsubTimetable = onSnapshot(
        doc(db, 'timetables', uid),
        snap => {
          const prev = recordMap.get(uid);
          if (!prev) return;
          recordMap.set(uid, {
            ...prev,
            timetable: snap.exists() ? ({ uid, ...snap.data() } as RawTimetableRecord) : null,
            timetableLoaded: true,
            timetableError: null
          });
          emitState();
        },
        err => {
          const prev = recordMap.get(uid);
          if (!prev) return;
          recordMap.set(uid, {
            ...prev,
            timetable: null,
            timetableLoaded: true,
            timetableError: err?.message || 'Unable to load member timetable.'
          });
          emitState();
        }
      );
      unsubscribers.push(unsubTimetable);

      const unsubPresence = onSnapshot(
        doc(db, 'presence', uid),
        snap => {
          const prev = recordMap.get(uid);
          if (!prev) return;
          recordMap.set(uid, {
            ...prev,
            presence: snap.exists() ? (snap.data() as PresenceHeartbeatDoc) : null,
            presenceLoaded: true
          });
          emitState();
        },
        () => {
          const prev = recordMap.get(uid);
          if (!prev) return;
          recordMap.set(uid, {
            ...prev,
            presence: null,
            presenceLoaded: true
          });
          emitState();
        }
      );
      unsubscribers.push(unsubPresence);
    });

    return () => {
      unsubscribers.forEach(u => u());
    };
  }
};
