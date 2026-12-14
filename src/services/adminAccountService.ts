import {
  collection,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  addDoc
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { AdminTier } from '../types';
import { stripUndefinedDeep } from '../utils/membershipAdmin';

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
    const activeUid = auth.currentUser?.uid;
    if (!activeUid) {
      throw new Error('Super Admin authentication required to provision admin accounts.');
    }

    const cleanUid = payload.uid.trim();
    const cleanEmail = payload.email.trim().toLowerCase();
    const cleanName = payload.name.trim();
    const cleanDepartment = (payload.department || 'Administration').trim() || 'Administration';

    if (!cleanUid || !cleanEmail || !cleanName) {
      throw new Error('UID, email, and administrator name are required.');
    }
    if (payload.tier !== 'admin' && payload.tier !== 'super_admin') {
      throw new Error('Invalid administrator tier selected.');
    }

    const now = new Date().toISOString();

    await setDoc(
      doc(db, 'admins', cleanUid),
      stripUndefinedDeep({
        uid: cleanUid,
        email: cleanEmail,
        fullName: cleanName,
        name: cleanName,
        department: cleanDepartment,
        tier: payload.tier,
        active: Boolean(payload.active),
        createdAt: now,
        updatedAt: now,
        createdBy: activeUid
      })
    );

    await setDoc(
      doc(db, 'users', cleanUid),
      stripUndefinedDeep({
        id: cleanUid,
        fullName: cleanName,
        name: cleanName,
        email: cleanEmail,
        role: 'admin',
        adminTier: payload.tier,
        department: cleanDepartment,
        profileCompleted: true,
        timetableSubmitted: true,
        onboardingCompleted: true,
        updatedAt: now
      }),
      { merge: true }
    );

    const cleanActor = actorName.trim() || 'Super Admin';
    await addDoc(collection(db, 'activityLogs'), {
      action: 'Provisioned Admin Account',
      target: `${cleanName} (${cleanEmail})`,
      summary: `Super Admin ${cleanActor} provisioned ${payload.tier} account for ${cleanEmail}.`,
      targetUid: cleanUid,
      actorUid: activeUid,
      userName: cleanActor,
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
    const activeUid = auth.currentUser?.uid;
    if (!activeUid) {
      throw new Error('Super Admin authentication required to update admin status.');
    }
    if (!active && uid === activeUid) {
      throw new Error('Safety protection: You cannot deactivate your own Super Admin account.');
    }

    const now = new Date().toISOString();

    await updateDoc(doc(db, 'admins', uid), {
      active: Boolean(active),
      updatedAt: now
    });

    const cleanActor = actorName.trim() || 'Super Admin';
    await addDoc(collection(db, 'activityLogs'), {
      action: active ? 'Activated Admin Account' : 'Deactivated Admin Account',
      target: adminEmail,
      summary: `Super Admin ${cleanActor} ${active ? 'activated' : 'deactivated'} admin account ${adminEmail}.`,
      targetUid: uid,
      actorUid: activeUid,
      userName: cleanActor,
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
    const activeUid = auth.currentUser?.uid;
    if (!activeUid) {
      throw new Error('Super Admin authentication required to modify admin tier.');
    }
    if (uid === activeUid && tier !== 'super_admin') {
      throw new Error('Safety protection: You cannot demote your own Super Admin access.');
    }
    if (tier !== 'admin' && tier !== 'super_admin') {
      throw new Error('Invalid administrator tier.');
    }

    const now = new Date().toISOString();

    await updateDoc(doc(db, 'admins', uid), {
      tier,
      updatedAt: now
    });

    await setDoc(
      doc(db, 'users', uid),
      {
        adminTier: tier,
        updatedAt: now
      },
      { merge: true }
    );

    const cleanActor = actorName.trim() || 'Super Admin';
    await addDoc(collection(db, 'activityLogs'), {
      action: 'Changed Admin Tier',
      target: `${adminEmail} -> ${tier}`,
      summary: `Super Admin ${cleanActor} changed tier for ${adminEmail} to ${tier}.`,
      targetUid: uid,
      actorUid: activeUid,
      userName: cleanActor,
      userAvatar: '',
      category: 'security',
      createdAt: now,
      timestamp: now
    });
  }
};
