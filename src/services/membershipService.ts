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
  onSnapshot
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { GroupTeam, Role } from '../types';
import { isActiveOfficialDesk } from './deskService';

export interface UserDeskMembershipState {
  activeDeskIds: string[];
  pendingDeskIds: string[];
  rejectedDeskIds: string[];
}

export interface UserDeskMembershipsSnapshot {
  activeDeskIds: string[];
  pendingMembershipDeskIds: string[];
  rejectedMembershipDeskIds: string[];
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
      onData({ activeDeskIds: [], pendingMembershipDeskIds: [], rejectedMembershipDeskIds: [] });
      return () => {};
    }

    const q = query(collection(db, 'deskMembers'), where('uid', '==', uid));
    return onSnapshot(
      q,
      snapshot => {
        const active = new Set<string>();
        const pending = new Set<string>();
        const rejected = new Set<string>();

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
          }
        });

        onData({
          activeDeskIds: Array.from(active),
          pendingMembershipDeskIds: Array.from(pending).filter(id => !active.has(id)),
          rejectedMembershipDeskIds: Array.from(rejected).filter(id => !active.has(id))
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

    const membershipId = `${deskId}_${uid}`;
    const existingMembership = await getDoc(doc(db, 'deskMembers', membershipId));
    if (existingMembership.exists() && isActiveMembershipStatus(existingMembership.data()?.status)) {
      return 'already_joined';
    }

    const now = new Date().toISOString();
    await setDoc(doc(db, 'deskMembers', membershipId), {
      deskId,
      uid,
      role,
      status: 'active',
      joinedAt: now
    });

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
  }
};
