import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { GroupTeam } from '../types';
import { MOCK_GROUPS } from '../mock/mockData';

export const groupService = {
  async getGroupsByDesk(deskId?: string): Promise<GroupTeam[]> {
    try {
      const snap = await getDocs(collection(db, 'groups'));
      const all = snap.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
      return all.length > 0 ? all : MOCK_GROUPS;
    } catch (err) {
      console.warn('Firestore getGroupsByDesk error, falling back:', err);
      return MOCK_GROUPS;
    }
  },

  async createGroup(group: GroupTeam, creatorUid: string): Promise<void> {
    try {
      await setDoc(doc(db, 'groups', group.id), {
        ...group,
        createdBy: creatorUid,
        createdAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Firestore createGroup error:', err);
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
    }
  },

  async deleteGroup(groupId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'groups', groupId));
    } catch (err) {
      console.warn('Firestore deleteGroup error:', err);
    }
  }
};
