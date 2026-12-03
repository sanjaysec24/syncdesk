import { doc, setDoc, deleteDoc, getDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';

export const membershipService = {
  async joinDesk(deskId: string, uid: string): Promise<void> {
    const membershipId = `${deskId}_${uid}`;
    await setDoc(doc(db, 'deskMembers', membershipId), {
      deskId,
      uid,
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
    return snap.docs.map(d => d.data().deskId);
  },

  async getDeskMembers(deskId: string): Promise<string[]> {
    const q = query(collection(db, 'deskMembers'), where('deskId', '==', deskId));
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data().uid);
  }
};
