import {
  doc,
  setDoc,
  deleteDoc,
  getDoc,
  collection,
  getDocs,
  query,
  where,
  arrayUnion,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  addDoc
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { GroupTeam, Role } from '../types';
import { isActiveOfficialDesk } from './deskService';
import {
  assertNoUndefinedDeep,
  buildMembershipApprovalWrites,
  buildMembershipRejectionWrites,
  stripUndefinedDeep
} from '../utils/membershipAdmin';
import { isValidSnapshotDisplayName, sanitizeFullNameInput } from '../utils/userDisplayName';

export interface UserDeskMembershipState {
  activeDeskIds: string[];
  pendingDeskIds: string[];
  rejectedDeskIds: string[];
}

export interface UserDeskMembershipsSnapshot {
  activeDeskIds: string[];
  pendingMembershipDeskIds: string[];
  rejectedMembershipDeskIds: string[];
  joinedAtByDeskId?: Record<string, string>;
}

export interface UserRequestSnapshot {
  pendingDeskIds: string[];
  rejectedDeskIds: string[];
}

const isActiveMembershipStatus = (status?: unknown): boolean => {
  return status !== 'pending' && status !== 'rejected';
};

export const membershipService = {
  async joinDesk(deskId: string, uid: string, role: Role = 'student'): Promise<void> {
    const membershipId = `${deskId}_${uid}`;
    await setDoc(doc(db, 'deskMembers', membershipId), {
      deskId,
      uid,
      role,
      status: 'active',
      joinedAt: new Date().toISOString()
    });
  },

  async leaveDesk(deskId: string, uid: string): Promise<void> {
    const membershipId = `${deskId}_${uid}`;
    await deleteDoc(doc(db, 'deskMembers', membershipId));
  },

  async getUserDesks(uid: string): Promise<string[]> {
    const q = query(collection(db, 'deskMembers'), where('uid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .filter(d => isActiveMembershipStatus(d.data().status))
      .map(d => String(d.data().deskId))
      .filter(Boolean);
  },

  async getDeskMembers(deskId: string): Promise<string[]> {
    const q = query(collection(db, 'deskMembers'), where('deskId', '==', deskId));
    const snap = await getDocs(q);
    return snap.docs
      .filter(d => isActiveMembershipStatus(d.data().status))
      .map(d => String(d.data().uid))
      .filter(Boolean);
  },

  async checkActiveMembershipStrict(deskId: string, uid: string): Promise<boolean> {
    if (!deskId || !uid) return false;
    const membershipSnap = await getDoc(doc(db, 'deskMembers', `${deskId}_${uid}`));
    if (membershipSnap.exists() && isActiveMembershipStatus(membershipSnap.data()?.status)) {
      return true;
    }

    const deskSnap = await getDoc(doc(db, 'desks', deskId));
    if (deskSnap.exists()) {
      const desk = deskSnap.data() as GroupTeam;
      if (desk.leaderId === uid || (Array.isArray(desk.members) && desk.members.includes(uid))) {
        return true;
      }
    }

    return false;
  },

  subscribeToUserDeskMemberships(
    uid: string,
    onData: (state: UserDeskMembershipsSnapshot) => void,
    onError?: (error: Error) => void
  ): () => void {
    if (!uid) {
      onData({
        activeDeskIds: [],
        pendingMembershipDeskIds: [],
        rejectedMembershipDeskIds: [],
        joinedAtByDeskId: {}
      });
      return () => {};
    }

    const q = query(collection(db, 'deskMembers'), where('uid', '==', uid));
    return onSnapshot(
      q,
      snapshot => {
        const active = new Set<string>();
        const pending = new Set<string>();
        const rejected = new Set<string>();
        const joinedAtByDeskId: Record<string, string> = {};

        snapshot.docs.forEach(d => {
          const data = d.data();
          const deskId = String(data.deskId || '');
          if (!deskId) return;

          if (data.status === 'pending') {
            pending.add(deskId);
          } else if (data.status === 'rejected') {
            rejected.add(deskId);
          } else {
            active.add(deskId);
            const joinedRaw = data.joinedAt || data.approvedAt || data.updatedAt || data.requestedAt;
            if (typeof joinedRaw === 'string' && joinedRaw.trim()) {
              joinedAtByDeskId[deskId] = joinedRaw.trim();
            }
          }
        });

        onData({
          activeDeskIds: Array.from(active),
          pendingMembershipDeskIds: Array.from(pending).filter(id => !active.has(id)),
          rejectedMembershipDeskIds: Array.from(rejected).filter(id => !active.has(id)),
          joinedAtByDeskId
        });
      },
      err => {
        console.warn('Firestore subscribeToUserDeskMemberships error:', err);
        onError?.(err);
      }
    );
  },

  subscribeToDeskMembers(
    deskId: string,
    onData: (members: Array<{ uid: string; role: Role }>) => void,
    onError?: (error: Error) => void
  ): () => void {
    if (!deskId) {
      onData([]);
      return () => {};
    }

    const q = query(collection(db, 'deskMembers'), where('deskId', '==', deskId));
    return onSnapshot(
      q,
      snapshot => {
        const seen = new Map<string, Role>();
        snapshot.docs.forEach(d => {
          const data = d.data();
          if (!isActiveMembershipStatus(data.status)) return;
          const uid = String(data.uid || '').trim();
          if (!uid) return;
          const role: Role =
            data.role === 'faculty' || data.role === 'admin' ? data.role : 'student';
          seen.set(uid, role);
        });

        onData(Array.from(seen.entries()).map(([uid, role]) => ({ uid, role })));
      },
      err => {
        console.warn('Firestore subscribeToDeskMembers error:', err);
        onError?.(err);
      }
    );
  },

  subscribeToUserRequestState(
    uid: string,
    onData: (state: UserRequestSnapshot) => void,
    onError?: (error: Error) => void
  ): () => void {
    if (!uid) {
      onData({ pendingDeskIds: [], rejectedDeskIds: [] });
      return () => {};
    }

    return onSnapshot(
      doc(db, 'users', uid),
      snapshot => {
        if (!snapshot.exists()) {
          onData({ pendingDeskIds: [], rejectedDeskIds: [] });
          return;
        }

        const data = snapshot.data();
        const pendingSet = new Set<string>(
          Array.isArray(data?.pendingDeskRequestIds) ? data.pendingDeskRequestIds.map(String) : []
        );
        const rejectedSet = new Set<string>(
          Array.isArray(data?.rejectedDeskRequestIds) ? data.rejectedDeskRequestIds.map(String) : []
        );

        const requestMap = data?.pendingMembershipRequests;
        if (requestMap && typeof requestMap === 'object') {
          Object.entries(requestMap).forEach(([deskId, reqVal]: [string, any]) => {
            if (!reqVal || typeof reqVal !== 'object') return;
            if (reqVal.status === 'rejected') {
              pendingSet.delete(deskId);
              rejectedSet.add(deskId);
            } else if (reqVal.status === 'approved') {
              pendingSet.delete(deskId);
              rejectedSet.delete(deskId);
            } else if (reqVal.status === 'pending') {
              pendingSet.add(deskId);
            }
          });
        }

        // Rejected status takes precedence over stale pending entries
        rejectedSet.forEach(id => pendingSet.delete(id));

        onData({
          pendingDeskIds: Array.from(pendingSet),
          rejectedDeskIds: Array.from(rejectedSet)
        });
      },
      err => {
        console.warn('Firestore subscribeToUserRequestState error:', err);
        onError?.(err);
      }
    );
  },

  subscribeToDeskMemberCounts(
    onData: (countsByDeskId: Record<string, number>) => void,
    onError?: (error: Error) => void
  ): () => void {
    return onSnapshot(
      collection(db, 'deskMembers'),
      snapshot => {
        const membersPerDesk: Record<string, Set<string>> = {};
        snapshot.docs.forEach(d => {
          const data = d.data();
          if (!isActiveMembershipStatus(data.status)) return;
          const deskId = String(data.deskId || '');
          const uid = String(data.uid || '');
          if (!deskId || !uid) return;
          if (!membersPerDesk[deskId]) {
            membersPerDesk[deskId] = new Set<string>();
          }
          membersPerDesk[deskId].add(uid);
        });

        const counts: Record<string, number> = {};
        Object.entries(membersPerDesk).forEach(([deskId, uidSet]) => {
          counts[deskId] = uidSet.size;
        });
        onData(counts);
      },
      err => {
        console.warn('Firestore subscribeToDeskMemberCounts error:', err);
        onError?.(err);
      }
    );
  },

  async getUserMembershipAndRequestState(uid: string): Promise<UserDeskMembershipState> {
    if (!uid) return { activeDeskIds: [], pendingDeskIds: [], rejectedDeskIds: [] };

    const [membersSnap, userSnap] = await Promise.all([
      getDocs(query(collection(db, 'deskMembers'), where('uid', '==', uid))),
      getDoc(doc(db, 'users', uid))
    ]);

    const activeSet = new Set<string>();
    const pendingSet = new Set<string>();
    const rejectedSet = new Set<string>();

    membersSnap.docs.forEach(d => {
      const data = d.data();
      const deskId = String(data.deskId || '');
      if (!deskId) return;
      if (data.status === 'pending') {
        pendingSet.add(deskId);
      } else if (data.status === 'rejected') {
        rejectedSet.add(deskId);
      } else {
        activeSet.add(deskId);
      }
    });

    const userData = userSnap.exists() ? userSnap.data() : {};
    if (Array.isArray(userData?.pendingDeskRequestIds)) {
      userData.pendingDeskRequestIds.map(String).forEach((id: string) => pendingSet.add(id));
    }
    if (Array.isArray(userData?.rejectedDeskRequestIds)) {
      userData.rejectedDeskRequestIds.map(String).forEach((id: string) => rejectedSet.add(id));
    }
    if (userData?.pendingMembershipRequests && typeof userData.pendingMembershipRequests === 'object') {
      Object.entries(userData.pendingMembershipRequests).forEach(([deskId, reqVal]: [string, any]) => {
        if (!reqVal || typeof reqVal !== 'object') return;
        if (reqVal.status === 'rejected') {
          pendingSet.delete(deskId);
          rejectedSet.add(deskId);
        } else if (reqVal.status === 'approved') {
          pendingSet.delete(deskId);
          rejectedSet.delete(deskId);
        } else if (reqVal.status === 'pending') {
          pendingSet.add(deskId);
        }
      });
    }

    activeSet.forEach(id => {
      pendingSet.delete(id);
      rejectedSet.delete(id);
    });
    rejectedSet.forEach(id => pendingSet.delete(id));

    return {
      activeDeskIds: Array.from(activeSet),
      pendingDeskIds: Array.from(pendingSet),
      rejectedDeskIds: Array.from(rejectedSet)
    };
  },

  async joinOpenDesk(
    deskId: string,
    uid: string,
    role: Role = 'faculty'
  ): Promise<'joined' | 'already_joined'> {
    const activeUid = auth.currentUser?.uid;
    if (!activeUid || activeUid !== uid) {
      throw new Error('Authentication mismatch: Cannot join a desk for another user.');
    }

    const deskSnap = await getDoc(doc(db, 'desks', deskId));
    if (!deskSnap.exists()) {
      throw new Error('This official desk could not be found.');
    }
    const desk = { id: deskSnap.id, ...deskSnap.data() } as GroupTeam;
    if (!isActiveOfficialDesk(desk)) {
      throw new Error('This desk is no longer active.');
    }

    const policy = desk.joiningPolicy || 'open';

    if (policy === 'restricted') {
      throw new Error('This desk is restricted. Joining is disabled by the administrator.');
    }
    if (policy === 'approval') {
      throw new Error('This desk requires administrator approval. Please submit a join request instead.');
    }

    const userSnap = await getDoc(doc(db, 'users', uid));
    const userData = userSnap.exists() ? userSnap.data() : {};
    if (userData?.accountStatus === 'deactivated' || userData?.isDisabled === true) {
      throw new Error('Your account has been deactivated by an administrator.');
    }
    if (userData?.restrictions?.deskJoinRestricted === true) {
      throw new Error(
        userData?.restrictions?.restrictionReason
          ? `Joining desks is restricted: ${userData.restrictions.restrictionReason}`
          : 'Joining desks is currently restricted for your account.'
      );
    }

    const membershipId = `${deskId}_${uid}`;
    const existingMembership = await getDoc(doc(db, 'deskMembers', membershipId));
    if (existingMembership.exists() && isActiveMembershipStatus(existingMembership.data()?.status)) {
      return 'already_joined';
    }

    const now = new Date().toISOString();
    const payload = stripUndefinedDeep({
      deskId,
      uid,
      role,
      status: 'active',
      joinedAt: now
    });
    assertNoUndefinedDeep(payload, 'deskMembers.joinOpenDesk');
    await setDoc(doc(db, 'deskMembers', membershipId), payload);

    return 'joined';
  },

  async submitDeskJoinRequest(
    deskId: string,
    uid: string,
    role: Role = 'faculty'
  ): Promise<'requested' | 'already_requested' | 'already_joined'> {
    const activeUid = auth.currentUser?.uid;
    if (!activeUid || activeUid !== uid) {
      throw new Error('Authentication mismatch: Cannot submit a request for another user.');
    }

    const deskSnap = await getDoc(doc(db, 'desks', deskId));
    if (!deskSnap.exists()) {
      throw new Error('This official desk could not be found.');
    }
    const desk = { id: deskSnap.id, ...deskSnap.data() } as GroupTeam;
    if (!isActiveOfficialDesk(desk)) {
      throw new Error('This desk is no longer active.');
    }

    const policy = desk.joiningPolicy || 'open';

    if (policy === 'restricted') {
      throw new Error('This desk is restricted. Requests are not permitted.');
    }
    if (policy !== 'approval') {
      throw new Error('This desk is open for direct joining.');
    }

    const membershipId = `${deskId}_${uid}`;
    const existingMembership = await getDoc(doc(db, 'deskMembers', membershipId));
    if (existingMembership.exists()) {
      const mStatus = existingMembership.data()?.status;
      if (mStatus === 'pending') {
        return 'already_requested';
      }
      if (mStatus === 'rejected') {
        throw new Error('Your join request for this desk was rejected by the administrator.');
      }
      return 'already_joined';
    }

    const userSnap = await getDoc(doc(db, 'users', uid));
    const userData = userSnap.exists() ? userSnap.data() : {};
    if (userData?.accountStatus === 'deactivated' || userData?.isDisabled === true) {
      throw new Error('Your account has been deactivated by an administrator.');
    }
    if (userData?.restrictions?.deskJoinRestricted === true) {
      throw new Error(
        userData?.restrictions?.restrictionReason
          ? `Desk requests are restricted: ${userData.restrictions.restrictionReason}`
          : 'Submitting desk join requests is currently restricted for your account.'
      );
    }

    const existingRejected: string[] = Array.isArray(userData?.rejectedDeskRequestIds)
      ? userData.rejectedDeskRequestIds.map(String)
      : [];
    const reqEntryStatus = userData?.pendingMembershipRequests?.[deskId]?.status;

    if (existingRejected.includes(deskId) || reqEntryStatus === 'rejected') {
      throw new Error('Your join request for this desk was rejected by the administrator.');
    }

    const existingPending: string[] = Array.isArray(userData?.pendingDeskRequestIds)
      ? userData.pendingDeskRequestIds.map(String)
      : [];

    if (
      existingPending.includes(deskId) ||
      reqEntryStatus === 'pending' ||
      (Array.isArray(desk.pendingRequests) && desk.pendingRequests.includes(uid))
    ) {
      return 'already_requested';
    }

    const now = new Date().toISOString();
    const requestId = `req_${deskId}_${uid}`;

    await setDoc(
      doc(db, 'users', uid),
      {
        pendingDeskRequestIds: arrayUnion(deskId),
        pendingMembershipRequests: {
          [deskId]: {
            requestId,
            deskId,
            uid,
            role,
            status: 'pending',
            requestedAt: now
          }
        },
        updatedAt: now
      },
      { merge: true }
    );

    return 'requested';
  },

  async approveDeskMembershipRequest(params: {
    deskId: string;
    deskName: string;
    uid: string;
    userName: string;
    role: Role;
    adminUid: string;
    adminName: string;
    requestedAt?: unknown;
  }): Promise<void> {
    const activeAdminUid = auth.currentUser?.uid || params.adminUid;
    if (!activeAdminUid) {
      throw new Error('Administrator session required to approve membership requests.');
    }

    const membershipId = `${params.deskId}_${params.uid}`;
    const memberRef = doc(db, 'deskMembers', membershipId);
    const userRef = doc(db, 'users', params.uid);
    const deskRef = doc(db, 'desks', params.deskId);
    const nowIso = new Date().toISOString();

    await runTransaction(db, async tx => {
      const [memberSnap, userSnap, deskSnap] = await Promise.all([
        tx.get(memberRef),
        tx.get(userRef),
        tx.get(deskRef)
      ]);

      const { memberDoc, userUpdate, deskUpdate } = buildMembershipApprovalWrites(
        {
          deskId: params.deskId,
          uid: params.uid,
          role: params.role,
          adminUid: activeAdminUid,
          adminName: params.adminName,
          requestedAt: params.requestedAt,
          nowIso,
          serverTimestampSentinel: serverTimestamp()
        },
        {
          memberDocExists: memberSnap.exists(),
          memberStatus: memberSnap.exists() ? memberSnap.data()?.status : undefined,
          memberRequestedAt: memberSnap.exists() ? memberSnap.data()?.requestedAt : undefined,
          userData: userSnap.exists() ? userSnap.data() : null,
          deskData: deskSnap.exists() ? deskSnap.data() : null
        }
      );

      tx.set(memberRef, memberDoc);
      if (userSnap.exists()) {
        tx.update(userRef, userUpdate);
      }
      if (deskSnap.exists()) {
        tx.update(deskRef, deskUpdate);
      }
    });

    const cleanAdminName = isValidSnapshotDisplayName(params.adminName)
      ? sanitizeFullNameInput(params.adminName)
      : 'Administrator';
    const cleanUserName = isValidSnapshotDisplayName(params.userName)
      ? sanitizeFullNameInput(params.userName)
      : 'User';
    await addDoc(collection(db, 'activityLogs'), {
      action: 'Approved Desk Membership',
      target: `${cleanUserName} (${params.deskName})`,
      summary: `Administrator ${cleanAdminName} approved ${cleanUserName} for desk ${params.deskName}.`,
      deskId: params.deskId,
      deskName: params.deskName,
      targetUid: params.uid,
      actorUid: activeAdminUid,
      userName: cleanAdminName,
      userAvatar: '',
      category: 'admin',
      createdAt: nowIso,
      timestamp: nowIso
    });

    try {
      await addDoc(collection(db, 'notifications'), {
        recipientUid: params.uid,
        title: `Desk Membership Approved: ${params.deskName}`,
        message: `Your join request for "${params.deskName}" was approved. You can now enter the workspace.`,
        type: 'group',
        read: false,
        linkTo: `/desk/${params.deskId}`,
        timestamp: nowIso,
        createdAt: nowIso
      });
    } catch (notifErr) {
      console.warn('[MembershipService] Notification creation warning after approval:', notifErr);
    }
  },

  async rejectDeskMembershipRequest(params: {
    deskId: string;
    deskName: string;
    uid: string;
    userName: string;
    role: Role;
    adminUid: string;
    adminName: string;
    requestedAt?: unknown;
    rejectionReason?: string;
  }): Promise<void> {
    const activeAdminUid = auth.currentUser?.uid || params.adminUid;
    if (!activeAdminUid) {
      throw new Error('Administrator session required to reject membership requests.');
    }

    const membershipId = `${params.deskId}_${params.uid}`;
    const memberRef = doc(db, 'deskMembers', membershipId);
    const userRef = doc(db, 'users', params.uid);
    const deskRef = doc(db, 'desks', params.deskId);
    const nowIso = new Date().toISOString();
    const cleanReason = (params.rejectionReason || '').trim();

    await runTransaction(db, async tx => {
      const [memberSnap, userSnap, deskSnap] = await Promise.all([
        tx.get(memberRef),
        tx.get(userRef),
        tx.get(deskRef)
      ]);

      const { memberDoc, userUpdate, deskUpdate } = buildMembershipRejectionWrites(
        {
          deskId: params.deskId,
          uid: params.uid,
          role: params.role,
          adminUid: activeAdminUid,
          adminName: params.adminName,
          requestedAt: params.requestedAt,
          rejectionReason: cleanReason,
          nowIso,
          serverTimestampSentinel: serverTimestamp()
        },
        {
          memberDocExists: memberSnap.exists(),
          memberStatus: memberSnap.exists() ? memberSnap.data()?.status : undefined,
          memberRequestedAt: memberSnap.exists() ? memberSnap.data()?.requestedAt : undefined,
          userData: userSnap.exists() ? userSnap.data() : null,
          deskData: deskSnap.exists() ? deskSnap.data() : null
        }
      );

      tx.set(memberRef, memberDoc);
      if (userSnap.exists()) {
        tx.update(userRef, userUpdate);
      }
      if (deskSnap.exists()) {
        tx.update(deskRef, deskUpdate);
      }
    });

    const cleanAdminName = isValidSnapshotDisplayName(params.adminName)
      ? sanitizeFullNameInput(params.adminName)
      : 'Administrator';
    const cleanUserName = isValidSnapshotDisplayName(params.userName)
      ? sanitizeFullNameInput(params.userName)
      : 'User';
    await addDoc(collection(db, 'activityLogs'), {
      action: 'Rejected Desk Membership',
      target: `${cleanUserName} (${params.deskName})`,
      summary: cleanReason
        ? `Administrator ${cleanAdminName} rejected ${cleanUserName} for desk ${params.deskName}. Reason: ${cleanReason}`
        : `Administrator ${cleanAdminName} rejected ${cleanUserName} for desk ${params.deskName}.`,
      deskId: params.deskId,
      deskName: params.deskName,
      targetUid: params.uid,
      ...(cleanReason ? { rejectionReason: cleanReason } : {}),
      actorUid: activeAdminUid,
      userName: cleanAdminName,
      userAvatar: '',
      category: 'admin',
      createdAt: nowIso,
      timestamp: nowIso
    });

    try {
      await addDoc(collection(db, 'notifications'), {
        recipientUid: params.uid,
        title: `Desk Membership Request Declined: ${params.deskName}`,
        message: cleanReason
          ? `Your join request for "${params.deskName}" was declined. Reason: ${cleanReason}`
          : `Your join request for "${params.deskName}" was declined by the administrator.`,
        type: 'alert',
        read: false,
        timestamp: nowIso,
        createdAt: nowIso
      });
    } catch (notifErr) {
      console.warn('[MembershipService] Notification creation warning after rejection:', notifErr);
    }
  },

  async removeDeskMemberByAdmin(params: {
    deskId: string;
    deskName: string;
    uid: string;
    userName: string;
    adminUid: string;
    adminName: string;
  }): Promise<void> {
    const activeAdminUid = auth.currentUser?.uid || params.adminUid;
    if (!activeAdminUid) {
      throw new Error('Administrator session required to remove desk members.');
    }

    const membershipId = `${params.deskId}_${params.uid}`;
    const memberRef = doc(db, 'deskMembers', membershipId);
    const userRef = doc(db, 'users', params.uid);
    const deskRef = doc(db, 'desks', params.deskId);
    const nowIso = new Date().toISOString();

    await runTransaction(db, async tx => {
      const [memberSnap, userSnap, deskSnap] = await Promise.all([
        tx.get(memberRef),
        tx.get(userRef),
        tx.get(deskRef)
      ]);

      if (memberSnap.exists()) {
        tx.delete(memberRef);
      }

      if (userSnap.exists()) {
        const userData = userSnap.data();
        const nextJoined = Array.isArray(userData.joinedDeskIds)
          ? userData.joinedDeskIds.map(String).filter(id => id !== params.deskId)
          : [];
        tx.update(userRef, {
          joinedDeskIds: nextJoined,
          deskJoined: nextJoined.length > 0,
          updatedAt: nowIso
        });
      }

      if (deskSnap.exists()) {
        const deskData = deskSnap.data();
        const nextMembers = Array.isArray(deskData.members)
          ? deskData.members.map(String).filter(id => id !== params.uid)
          : [];
        tx.update(deskRef, {
          members: nextMembers,
          updatedAt: nowIso,
          updatedBy: activeAdminUid
        });
      }
    });

    const cleanAdminName = isValidSnapshotDisplayName(params.adminName)
      ? sanitizeFullNameInput(params.adminName)
      : 'Administrator';
    const cleanUserName = isValidSnapshotDisplayName(params.userName)
      ? sanitizeFullNameInput(params.userName)
      : 'User';
    await addDoc(collection(db, 'activityLogs'), {
      action: 'Removed Desk Member',
      target: `${cleanUserName} (${params.deskName})`,
      summary: `Administrator ${cleanAdminName} removed ${cleanUserName} from desk ${params.deskName}.`,
      deskId: params.deskId,
      deskName: params.deskName,
      targetUid: params.uid,
      actorUid: activeAdminUid,
      userName: cleanAdminName,
      userAvatar: '',
      category: 'admin',
      createdAt: nowIso,
      timestamp: nowIso
    });
  }
};
