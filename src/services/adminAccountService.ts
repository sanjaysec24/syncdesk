import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  onSnapshot,
  addDoc,
  getDoc
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { AdminTier } from '../types';

export interface AdminAccountRecord {
  uid: string;
  email: string;
  name: string;
  department: string;
  tier: AdminTier;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export const adminAccountService = {
  subscribeToAdmins(
    onData: (records: AdminAccountRecord[]) => void,
    onError: (error: Error) => void
  ): () => void {
    return onSnapshot(
      collection(db, 'admins'),
      snapshot => {
        const list = snapshot.docs.map(d => ({
          uid: d.id,
          ...d.data()
        } as AdminAccountRecord));
        onData(list);
      },
      err => {
        console.warn('[AdminAccountService] Failed to subscribe to /admins:', err);
        onError(err);
      }
    );
  },

  async provisionAdminAccount(
    payload: {
      uid: string;
      email: string;
      name: string;
      department: string;
      tier: AdminTier;
      active: boolean;
    },
    actorName: string
  ): Promise<void> {
    const now = new Date().toISOString();
    const activeUid = auth.currentUser?.uid || 'super_admin';

    // 1. Create or set document in /admins/{uid}
    await setDoc(doc(db, 'admins', payload.uid), {
      uid: payload.uid,
      email: payload.email.trim().toLowerCase(),
      name: payload.name.trim(),
      department: payload.department.trim(),
      tier: payload.tier,
      active: payload.active,
      createdAt: now,
      updatedAt: now,
      createdBy: activeUid
    });

    // 2. Also ensure /users/{uid} document exists with role 'admin' and adminTier
    await setDoc(
      doc(db, 'users', payload.uid),
      {
        id: payload.uid,
        name: payload.name.trim(),
        email: payload.email.trim().toLowerCase(),
        role: 'admin',
        adminTier: payload.tier,
        department: payload.department.trim(),
        profileCompleted: true,
        timetableSubmitted: true,
        updatedAt: now
      },
      { merge: true }
    );

    // 3. Record activity log
    await addDoc(collection(db, 'activityLogs'), {
      action: 'Provisioned Admin Account',
      target: `${payload.name} (${payload.email})`,
      summary: `Super Admin ${actorName} provisioned ${payload.tier} account for ${payload.email}.`,
      actorUid: activeUid,
      userName: actorName,
      userAvatar: '',
      category: 'security',
      createdAt: now,
      timestamp: now
    });
  },

  async updateAdminStatus(
    uid: string,
    active: boolean,
    adminEmail: string,
    actorName: string
  ): Promise<void> {
    const now = new Date().toISOString();
    const activeUid = auth.currentUser?.uid || 'super_admin';

    await updateDoc(doc(db, 'admins', uid), {
      active,
      updatedAt: now
    });

    await addDoc(collection(db, 'activityLogs'), {
      action: active ? 'Activated Admin Account' : 'Deactivated Admin Account',
      target: adminEmail,
      summary: `Super Admin ${actorName} ${active ? 'activated' : 'deactivated'} admin account ${adminEmail}.`,
      actorUid: activeUid,
      userName: actorName,
      userAvatar: '',
      category: 'security',
      createdAt: now,
      timestamp: now
    });
  },

  async updateAdminTier(
    uid: string,
    tier: AdminTier,
    adminEmail: string,
    actorName: string
  ): Promise<void> {
    const now = new Date().toISOString();
    const activeUid = auth.currentUser?.uid || 'super_admin';

    await updateDoc(doc(db, 'admins', uid), {
      tier,
      updatedAt: now
    });

    await updateDoc(doc(db, 'users', uid), {
      adminTier: tier,
      updatedAt: now
    });

    await addDoc(collection(db, 'activityLogs'), {
      action: 'Changed Admin Tier',
      target: `${adminEmail} -> ${tier}`,
      summary: `Super Admin ${actorName} changed tier for ${adminEmail} to ${tier}.`,
      actorUid: activeUid,
      userName: actorName,
      userAvatar: '',
      category: 'security',
      createdAt: now,
      timestamp: now
    });
  }
};
