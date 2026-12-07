import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { GroupTeam } from '../types';
import { MOCK_GROUPS } from '../mock/mockData';

export interface OfficialFeaturedDesksResult {
  desks: GroupTeam[];
  totalOfficialCount: number;
  eligibleFeaturedCount: number;
}

export const isActiveOfficialDesk = (desk: GroupTeam): boolean => {
  return desk.status !== 'archived' && desk.status !== 'inactive' && desk.isActive !== false;
};

const getFeaturedOrderValue = (desk: GroupTeam): number => {
  if (typeof desk.featuredOrder === 'number' && Number.isFinite(desk.featuredOrder)) {
    return desk.featuredOrder;
  }
  if (typeof desk.featuredRank === 'number' && Number.isFinite(desk.featuredRank)) {
    return desk.featuredRank;
  }
  return Number.MAX_SAFE_INTEGER;
};

const isExplicitlyFeaturedOfficialDesk = (desk: GroupTeam): boolean => {
  if (!isActiveOfficialDesk(desk)) return false;

  return (
    desk.isFeatured === true ||
    desk.featured === true ||
    (typeof desk.featuredOrder === 'number' && Number.isFinite(desk.featuredOrder)) ||
    (typeof desk.featuredRank === 'number' && Number.isFinite(desk.featuredRank))
  );
};

export const deskService = {
  isActiveOfficialDesk,

  subscribeToOfficialDesks(
    onData: (desks: GroupTeam[]) => void,
    onError?: (error: Error) => void
  ): () => void {
    return onSnapshot(
      collection(db, 'desks'),
      snapshot => {
        const activeDesks = snapshot.docs
          .map(d => ({ id: d.id, ...d.data() } as GroupTeam))
          .filter(isActiveOfficialDesk)
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        onData(activeDesks);
      },
      err => {
        console.warn('Firestore subscribeToOfficialDesks error:', err);
        onError?.(err);
      }
    );
  },

  subscribeToDeskById(
    deskId: string,
    onData: (desk: GroupTeam | null) => void,
    onError?: (error: Error) => void
  ): () => void {
    if (!deskId) {
      onData(null);
      return () => {};
    }

    return onSnapshot(
      doc(db, 'desks', deskId),
      snapshot => {
        if (!snapshot.exists()) {
          onData(null);
          return;
        }
        const desk = { id: snapshot.id, ...snapshot.data() } as GroupTeam;
        onData(isActiveOfficialDesk(desk) ? desk : null);
      },
      err => {
        console.warn('Firestore subscribeToDeskById error:', err);
        onError?.(err);
      }
    );
  },

  async getOfficialDesksStrict(): Promise<GroupTeam[]> {
    const snap = await getDocs(collection(db, 'desks'));
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as GroupTeam))
      .filter(isActiveOfficialDesk)
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  },

  async getOfficialDeskByIdStrict(deskId: string): Promise<GroupTeam | null> {
    if (!deskId) return null;
    const snap = await getDoc(doc(db, 'desks', deskId));
    if (!snap.exists()) return null;
    const desk = { id: snap.id, ...snap.data() } as GroupTeam;
    return isActiveOfficialDesk(desk) ? desk : null;
  },

  async getOfficialFeaturedDesks(): Promise<OfficialFeaturedDesksResult> {
    const snap = await getDocs(collection(db, 'desks'));
    const allOfficialDesks = snap.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));

    const eligibleFeatured = allOfficialDesks
      .filter(isExplicitlyFeaturedOfficialDesk)
      .sort((a, b) => {
        const orderDiff = getFeaturedOrderValue(a) - getFeaturedOrderValue(b);
        if (orderDiff !== 0) return orderDiff;
        return (a.name || '').localeCompare(b.name || '');
      });

    return {
      desks: eligibleFeatured.slice(0, 3),
      totalOfficialCount: allOfficialDesks.length,
      eligibleFeaturedCount: eligibleFeatured.length
    };
  },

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
