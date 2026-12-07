import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
  Unsubscribe
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { GroupTeam } from '../types';

export const groupService = {
  async getAllGroups(): Promise<GroupTeam[]> {
    try {
      const snap = await getDocs(collection(db, 'groups'));
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
    } catch (err) {
      console.warn('Firestore getAllGroups error:', err);
      return [];
    }
  },

  async getGroupsByDesk(deskId?: string): Promise<GroupTeam[]> {
    try {
      if (deskId) {
        const q = query(collection(db, 'groups'), where('deskId', '==', deskId));
        const snap = await getDocs(q);
        return snap.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
      }
      const snap = await getDocs(collection(db, 'groups'));
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
    } catch (err) {
      console.warn('Firestore getGroupsByDesk error:', err);
      return [];
    }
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
        console.warn('subscribeToGroups error:', err);
        onError?.(err);
      }
    );
  },

  subscribeToDeskGroups(
    deskId: string,
    onData: (groups: GroupTeam[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    const q = query(collection(db, 'groups'), where('deskId', '==', deskId));
    return onSnapshot(
      q,
      snapshot => {
        const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
        onData(list);
      },
      err => {
        console.warn('subscribeToDeskGroups error:', err);
        onError?.(err);
      }
    );
  },

  async createGroup(group: GroupTeam, creatorUid: string): Promise<void> {
    try {
      await setDoc(doc(db, 'groups', group.id), {
        ...group,
        createdBy: creatorUid,
        leaderId: creatorUid,
        groupStatus: 'pending',
        status: 'pending',
        members: [creatorUid],
        membersCount: 1,
        avatar: group.avatar || '',
        createdAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Firestore createGroup error:', err);
      throw err;
    }
  },

  async updateGroup(groupId: string, fields: Partial<GroupTeam>): Promise<void> {
    try {
      await updateDoc(doc(db, 'groups', groupId), {
        ...fields,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Firestore updateGroup error:', err);
      throw err;
    }
  },

  async approveGroup(groupId: string, adminUid: string): Promise<void> {
    try {
      await updateDoc(doc(db, 'groups', groupId), {
        groupStatus: 'approved',
        status: 'active',
        approvedBy: adminUid,
        approvedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Firestore approveGroup error:', err);
      throw err;
    }
  },

  async rejectGroup(groupId: string, reason: string, adminUid: string): Promise<void> {
    try {
      await updateDoc(doc(db, 'groups', groupId), {
        groupStatus: 'rejected',
        status: 'archived',
        rejectionReason: reason,
        rejectedBy: adminUid,
        rejectedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Firestore rejectGroup error:', err);
      throw err;
    }
  },

  async joinGroup(groupId: string, userId: string): Promise<void> {
    try {
      const groupRef = doc(db, 'groups', groupId);
      const snap = await getDoc(groupRef);
      if (snap.exists()) {
        const data = snap.data() as GroupTeam;
        const currentMembers = data.members || [];
        if (!currentMembers.includes(userId)) {
          const updated = [...currentMembers, userId];
          await updateDoc(groupRef, {
            members: updated,
            membersCount: updated.length,
            updatedAt: new Date().toISOString()
          });
        }
      }
    } catch (err) {
      console.warn('Firestore joinGroup error:', err);
      throw err;
    }
  },

  async leaveGroup(groupId: string, userId: string): Promise<void> {
    try {
      const groupRef = doc(db, 'groups', groupId);
      const snap = await getDoc(groupRef);
      if (snap.exists()) {
        const data = snap.data() as GroupTeam;
        const currentMembers = data.members || [];
        const updated = currentMembers.filter(id => id !== userId);
        await updateDoc(groupRef, {
          members: updated,
          membersCount: updated.length,
          updatedAt: new Date().toISOString()
        });
      }
    } catch (err) {
      console.warn('Firestore leaveGroup error:', err);
      throw err;
    }
  },

  async deleteGroup(groupId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'groups', groupId));
    } catch (err) {
      console.warn('Firestore deleteGroup error:', err);
      throw err;
    }
  }
};
