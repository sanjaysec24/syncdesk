import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { GroupTeam } from '../types';
import { MOCK_GROUPS } from '../mock/mockData';

export const deskService = {
  async getAllDesks(): Promise<GroupTeam[]> {
    try {
      const snap = await getDocs(collection(db, 'desks'));
      const desks = snap.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
      return desks.length > 0 ? desks : MOCK_GROUPS;
    } catch (err) {
      console.warn('Firestore getAllDesks permission or network error, falling back:', err);
      return MOCK_GROUPS;
    }
  },

  async getDeskById(deskId: string): Promise<GroupTeam | null> {
    try {
      const snap = await getDoc(doc(db, 'desks', deskId));
      return snap.exists() ? ({ id: snap.id, ...snap.data() } as GroupTeam) : MOCK_GROUPS.find(g => g.id === deskId) || null;
    } catch (err) {
      console.warn('Firestore getDeskById error, falling back:', err);
      return MOCK_GROUPS.find(g => g.id === deskId) || null;
    }
  },

  async createDesk(deskData: GroupTeam, adminUid: string): Promise<void> {
    try {
      await setDoc(doc(db, 'desks', deskData.id), {
        ...deskData,
        createdBy: adminUid,
        createdAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Firestore createDesk error:', err);
    }
  },

  async updateDesk(deskId: string, fields: Partial<GroupTeam>): Promise<void> {
    try {
      await updateDoc(doc(db, 'desks', deskId), {
        ...fields,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Firestore updateDesk error:', err);
    }
  },

  async deleteDesk(deskId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'desks', deskId));
    } catch (err) {
      console.warn('Firestore deleteDesk error:', err);
    }
  }
};
