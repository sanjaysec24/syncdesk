import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, db, storage } from '../lib/firebase';
import { DeskIconKey, GroupTeam, Role } from '../types';
import { validateImageFile } from './profileMediaService';

export interface OfficialFeaturedDesksResult {
  desks: GroupTeam[];
  totalOfficialCount: number;
  eligibleFeaturedCount: number;
}

export interface AdminActor {
  uid: string;
  name: string;
  avatar?: string;
}

export interface DeskFormPayload {
  name: string;
  description: string;
  purpose?: string;
  category: GroupTeam['category'];
  department?: string;
  room?: string;
  meetingTime?: string;
  avatar: string;
  iconKey: DeskIconKey;
  joiningPolicy: 'open' | 'approval' | 'restricted';
  isFeatured: boolean;
  featuredOrder: number | null;
  isActive: boolean;
}

export interface DeskMemberBreakdown {
  total: number;
  students: number;
  faculty: number;
}

export const DESK_CATEGORIES: GroupTeam['category'][] = [
  'AICTE Idea Lab',
  'Capstone Project',
  'Department Club',
  'Research Cell',
  'Hackathon'
];

export const isSoftDeletedDesk = (desk: Partial<GroupTeam>): boolean => {
  return desk.isDeleted === true || Boolean(desk.deletedAt);
};

export const isActiveOfficialDesk = (desk: GroupTeam): boolean => {
  if (isSoftDeletedDesk(desk)) return false;
  return desk.status !== 'archived' && desk.status !== 'inactive' && desk.isActive !== false;
};

export const getFeaturedOrderValue = (desk: GroupTeam): number => {
  if (typeof desk.featuredOrder === 'number' && Number.isFinite(desk.featuredOrder)) {
    return desk.featuredOrder;
  }
  if (typeof desk.featuredRank === 'number' && Number.isFinite(desk.featuredRank)) {
    return desk.featuredRank;
  }
  return Number.MAX_SAFE_INTEGER;
};

export const isExplicitlyFeaturedOfficialDesk = (desk: GroupTeam): boolean => {
  if (!isActiveOfficialDesk(desk)) return false;

  return (
    desk.isFeatured === true ||
    desk.featured === true ||
    (typeof desk.featuredOrder === 'number' && Number.isFinite(desk.featuredOrder)) ||
    (typeof desk.featuredRank === 'number' && Number.isFinite(desk.featuredRank))
  );
};

export const isValidDeskImageUrl = (url: string): boolean => {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const formatPolicyLabel = (policy?: GroupTeam['joiningPolicy']): string => {
  if (policy === 'approval') return 'Approval Required';
  if (policy === 'restricted') return 'Restricted';
  return 'Open';
};

const createDeskSlugId = (name: string): string => {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `desk-${base || 'workspace'}-${Date.now().toString(36)}-${suffix}`;
};

const recordDeskActivityLog = async (params: {
  actor: AdminActor;
  action: string;
  deskId: string;
  deskName: string;
  summary: string;
}): Promise<void> => {
  const now = new Date().toISOString();
  const activeUid = auth.currentUser?.uid || params.actor.uid;

  await addDoc(collection(db, 'activityLogs'), {
    action: params.action,
    target: params.deskName,
    summary: params.summary,
    deskId: params.deskId,
    deskName: params.deskName,
    actorUid: activeUid,
    userName: params.actor.name?.trim() || 'Administrator',
    userAvatar: params.actor.avatar || '',
    category: 'admin',
    createdAt: now,
    timestamp: now
  });
};

export const deskService = {
  isActiveOfficialDesk,
  isSoftDeletedDesk,
  isExplicitlyFeaturedOfficialDesk,
  getFeaturedOrderValue,

  async uploadDeskImage(
    deskSlugOrId: string,
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<string> {
    if (!auth.currentUser?.uid) {
      throw new Error('Administrator authentication required to upload desk images.');
    }

    const validationError = validateImageFile(file);
    if (validationError) {
      throw new Error(validationError);
    }

    const safeSlug = (deskSlugOrId || 'desk')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 40) || 'desk';
    const safeFileName = (file.name || 'desk-image.jpg').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
    const storagePath = `projects/desks/${safeSlug}/${Date.now()}_${safeFileName}`;

    return new Promise((resolve, reject) => {
      const storageRef = ref(storage, storagePath);
      const task = uploadBytesResumable(storageRef, file, {
        contentType: file.type || 'image/jpeg'
      });

      task.on(
        'state_changed',
        snapshot => {
          if (snapshot.totalBytes > 0 && onProgress) {
            onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          }
        },
        err => {
          reject(new Error(err?.message || 'Unable to upload desk image.'));
        },
        async () => {
          try {
            const downloadUrl = await getDownloadURL(task.snapshot.ref);
            onProgress?.(100);
            resolve(downloadUrl);
          } catch (err: any) {
            reject(new Error(err?.message || 'Unable to retrieve uploaded desk image URL.'));
          }
        }
      );
    });
  },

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

  subscribeToAllDesksAdmin(
    onData: (desks: GroupTeam[]) => void,
    onError: (error: Error) => void
  ): () => void {
    return onSnapshot(
      collection(db, 'desks'),
      snapshot => {
        const allDesks = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
        onData(allDesks);
      },
      err => {
        console.warn('Firestore subscribeToAllDesksAdmin error:', err);
        onError(err);
      }
    );
  },

  subscribeToAccurateDeskMemberStats(
    onData: (statsByDeskId: Record<string, DeskMemberBreakdown>) => void,
    onError?: (error: Error) => void
  ): () => void {
    let usersReady = false;
    let membersReady = false;
    let desksReady = false;

    const validUserRoles = new Map<string, Role>();
    let memberDocs: Array<{ deskId: string; uid: string; role?: Role; status?: unknown }> = [];
    let deskDocs: Array<{ id: string; members: string[]; leaderId?: string }> = [];

    const recomputeAndEmit = () => {
      if (!usersReady || !membersReady || !desksReady) return;

      const deskUserSets = new Map<string, Map<string, Role | undefined>>();
      const blockedPairs = new Set<string>();

      const addActiveMember = (deskId: string, uid: string, role?: Role) => {
        if (!deskId || !uid) return;
        const userRole = validUserRoles.get(uid);
        if (!userRole) return; // Exclude deleted or nonexistent user accounts
        if (!deskUserSets.has(deskId)) {
          deskUserSets.set(deskId, new Map());
        }
        deskUserSets.get(deskId)!.set(uid, userRole || role);
      };

      memberDocs.forEach(entry => {
        if (!entry.deskId || !entry.uid) return;
        const pairKey = `${entry.deskId}::${entry.uid}`;
        if (entry.status === 'pending' || entry.status === 'rejected') {
          blockedPairs.add(pairKey);
          return;
        }
        addActiveMember(entry.deskId, entry.uid, entry.role);
      });

      deskDocs.forEach(desk => {
        if (Array.isArray(desk.members)) {
          desk.members.forEach(uid => {
            if (!uid) return;
            const pairKey = `${desk.id}::${uid}`;
            if (blockedPairs.has(pairKey)) return;
            addActiveMember(desk.id, uid);
          });
        }
      });

      const stats: Record<string, DeskMemberBreakdown> = {};
      deskUserSets.forEach((uidMap, deskId) => {
        let students = 0;
        let faculty = 0;
        uidMap.forEach(role => {
          if (role === 'faculty') faculty += 1;
          else if (role === 'student') students += 1;
        });
        stats[deskId] = {
          total: uidMap.size,
          students,
          faculty
        };
      });

      onData(stats);
    };

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      snapshot => {
        validUserRoles.clear();
        snapshot.docs.forEach(d => {
          const data = d.data();
          if (data?.isDeleted === true || Boolean(data?.deletedAt) || data?.status === 'deleted') {
            return;
          }
          const role = (data?.role as Role) || 'student';
          validUserRoles.set(d.id, role);
        });
        usersReady = true;
        recomputeAndEmit();
      },
      err => {
        console.warn('Firestore subscribeToAccurateDeskMemberStats (/users) error:', err);
        onError?.(err);
      }
    );

    const unsubMembers = onSnapshot(
      collection(db, 'deskMembers'),
      snapshot => {
        memberDocs = snapshot.docs.map(d => {
          const data = d.data();
          return {
            deskId: String(data?.deskId || ''),
            uid: String(data?.uid || ''),
            role: data?.role as Role | undefined,
            status: data?.status
          };
        });
        membersReady = true;
        recomputeAndEmit();
      },
      err => {
        console.warn('Firestore subscribeToAccurateDeskMemberStats (/deskMembers) error:', err);
        onError?.(err);
      }
    );

    const unsubDesks = onSnapshot(
      collection(db, 'desks'),
      snapshot => {
        deskDocs = snapshot.docs.map(d => {
          const data = d.data();
          return {
            id: d.id,
            members: Array.isArray(data?.members) ? data.members.map(String) : [],
            leaderId: typeof data?.leaderId === 'string' ? data.leaderId : undefined
          };
        });
        desksReady = true;
        recomputeAndEmit();
      },
      err => {
        console.warn('Firestore subscribeToAccurateDeskMemberStats (/desks) error:', err);
        onError?.(err);
      }
    );

    return () => {
      unsubUsers();
      unsubMembers();
      unsubDesks();
    };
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
    const activeOfficialDesks = allOfficialDesks.filter(isActiveOfficialDesk);

    const eligibleFeatured = activeOfficialDesks
      .filter(isExplicitlyFeaturedOfficialDesk)
      .sort((a, b) => {
        const orderDiff = getFeaturedOrderValue(a) - getFeaturedOrderValue(b);
        if (orderDiff !== 0) return orderDiff;
        return (a.name || '').localeCompare(b.name || '');
      });

    return {
      desks: eligibleFeatured.slice(0, 3),
      totalOfficialCount: activeOfficialDesks.length,
      eligibleFeaturedCount: eligibleFeatured.length
    };
  },

  async createOfficialDesk(payload: DeskFormPayload, actor: AdminActor): Promise<GroupTeam> {
    const trimmedName = payload.name.trim();
    const trimmedDescription = payload.description.trim();
    if (!trimmedName) throw new Error('Desk name is required.');
    if (!trimmedDescription) throw new Error('Desk description is required.');
    if (!DESK_CATEGORIES.includes(payload.category)) {
      throw new Error('Please choose a valid desk category.');
    }
    if (!['open', 'approval', 'restricted'].includes(payload.joiningPolicy)) {
      throw new Error('Please choose a valid joining policy.');
    }
    if (!isValidDeskImageUrl(payload.avatar)) {
      throw new Error('Desk image URL must start with https:// or /.');
    }

    const canFeature = payload.isActive && payload.isFeatured;
    let resolvedOrder: number | null = null;
    if (canFeature) {
      if (
        payload.featuredOrder === null ||
        !Number.isInteger(payload.featuredOrder) ||
        payload.featuredOrder < 0
      ) {
        throw new Error('Featured display order must be a valid non-negative integer.');
      }
      resolvedOrder = payload.featuredOrder;
    }

    const now = new Date().toISOString();
    const deskId = createDeskSlugId(trimmedName);
    const activeUid = auth.currentUser?.uid || actor.uid;

    const newDesk: GroupTeam = {
      id: deskId,
      name: trimmedName,
      description: trimmedDescription,
      purpose: (payload.purpose || trimmedDescription).trim(),
      department: (payload.department || '').trim(),
      category: payload.category,
      leaderId: activeUid,
      membersCount: 0,
      meetingTime: (payload.meetingTime || '').trim(),
      room: (payload.room || '').trim(),
      avatar: payload.avatar.trim(),
      iconKey: payload.iconKey,
      members: [],
      pendingRequests: [],
      joiningPolicy: payload.joiningPolicy,
      isFeatured: canFeature,
      featured: canFeature,
      featuredOrder: resolvedOrder,
      featuredRank: resolvedOrder,
      status: payload.isActive ? 'active' : 'inactive',
      isActive: payload.isActive,
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdAt: now,
      createdBy: activeUid,
      updatedAt: now,
      updatedBy: activeUid
    };

    await setDoc(doc(db, 'desks', deskId), newDesk);

    await recordDeskActivityLog({
      actor,
      action: 'Created official desk',
      deskId,
      deskName: trimmedName,
      summary: `Created ${trimmedName} (${payload.category}, ${formatPolicyLabel(payload.joiningPolicy)}, ${
        payload.isActive ? 'Active' : 'Inactive'
      }${canFeature ? `, Featured #${resolvedOrder}` : ''})`
    });

    return newDesk;
  },

  async updateOfficialDesk(
    existingDesk: GroupTeam,
    payload: DeskFormPayload,
    actor: AdminActor
  ): Promise<void> {
    const trimmedName = payload.name.trim();
    const trimmedDescription = payload.description.trim();
    if (!trimmedName) throw new Error('Desk name is required.');
    if (!trimmedDescription) throw new Error('Desk description is required.');
    if (!['open', 'approval', 'restricted'].includes(payload.joiningPolicy)) {
      throw new Error('Please choose a valid joining policy.');
    }
    if (!isValidDeskImageUrl(payload.avatar)) {
      throw new Error('Desk image URL must start with https:// or /.');
    }

    const deskDeleted = isSoftDeletedDesk(existingDesk);
    const canFeature = !deskDeleted && payload.isActive && payload.isFeatured;
    let resolvedOrder: number | null = null;
    if (canFeature) {
      if (
        payload.featuredOrder === null ||
        !Number.isInteger(payload.featuredOrder) ||
        payload.featuredOrder < 0
      ) {
        throw new Error('Featured display order must be a valid non-negative integer.');
      }
      resolvedOrder = payload.featuredOrder;
    }

    const now = new Date().toISOString();
    const activeUid = auth.currentUser?.uid || actor.uid;

    const prevPolicy = existingDesk.joiningPolicy || 'open';
    const prevActive = existingDesk.status !== 'inactive' && existingDesk.status !== 'archived' && existingDesk.isActive !== false;
    const prevFeatured = Boolean(
      existingDesk.isFeatured ||
        existingDesk.featured ||
        (typeof existingDesk.featuredOrder === 'number' && Number.isFinite(existingDesk.featuredOrder))
    );
    const prevOrder =
      typeof existingDesk.featuredOrder === 'number'
        ? existingDesk.featuredOrder
        : typeof existingDesk.featuredRank === 'number'
        ? existingDesk.featuredRank
        : null;

    // Update only edited fields; preserve members, pendingRequests, createdAt, createdBy, leaderId
    await updateDoc(doc(db, 'desks', existingDesk.id), {
      name: trimmedName,
      description: trimmedDescription,
      purpose: (payload.purpose || trimmedDescription).trim(),
      category: payload.category,
      department: (payload.department || '').trim(),
      room: (payload.room || '').trim(),
      meetingTime: (payload.meetingTime || '').trim(),
      avatar: payload.avatar.trim(),
      iconKey: payload.iconKey,
      joiningPolicy: payload.joiningPolicy,
      isFeatured: canFeature,
      featured: canFeature,
      featuredOrder: resolvedOrder,
      featuredRank: resolvedOrder,
      status: payload.isActive ? 'active' : 'inactive',
      isActive: payload.isActive,
      updatedAt: now,
      updatedBy: activeUid
    });

    const changeParts: string[] = [];
    if (trimmedName !== existingDesk.name || trimmedDescription !== existingDesk.description || payload.category !== existingDesk.category || (payload.department || '').trim() !== (existingDesk.department || '')) {
      changeParts.push('desk details');
    }
    if (prevPolicy !== payload.joiningPolicy) {
      await recordDeskActivityLog({
        actor,
        action: 'Changed desk joining policy',
        deskId: existingDesk.id,
        deskName: trimmedName,
        summary: `${formatPolicyLabel(prevPolicy)} -> ${formatPolicyLabel(payload.joiningPolicy)}`
      });
    }
    if (prevActive !== payload.isActive) {
      await recordDeskActivityLog({
        actor,
        action: payload.isActive ? 'Activated desk' : 'Deactivated desk',
        deskId: existingDesk.id,
        deskName: trimmedName,
        summary: payload.isActive
          ? 'Desk marked Active for discovery and eligible joining'
          : 'Desk marked Inactive and hidden from new discovery'
      });
    }
    if (prevFeatured !== canFeature) {
      await recordDeskActivityLog({
        actor,
        action: canFeature ? 'Enabled featured desk' : 'Disabled featured desk',
        deskId: existingDesk.id,
        deskName: trimmedName,
        summary: canFeature
          ? `Marked featured at display order #${resolvedOrder}`
          : 'Removed from featured desks'
      });
    } else if (canFeature && prevOrder !== resolvedOrder) {
      await recordDeskActivityLog({
        actor,
        action: 'Updated featured desk order',
        deskId: existingDesk.id,
        deskName: trimmedName,
        summary: `Featured display order changed from #${prevOrder ?? 'unset'} to #${resolvedOrder}`
      });
    }

    if (changeParts.length > 0 || (prevPolicy === payload.joiningPolicy && prevActive === payload.isActive && prevFeatured === canFeature && prevOrder === resolvedOrder)) {
      await recordDeskActivityLog({
        actor,
        action: 'Updated official desk',
        deskId: existingDesk.id,
        deskName: trimmedName,
        summary: `Updated ${changeParts.length > 0 ? changeParts.join(', ') : 'configuration'} for ${trimmedName}`
      });
    }
  },

  async setDeskActiveStatus(desk: GroupTeam, nextActive: boolean, actor: AdminActor): Promise<void> {
    const now = new Date().toISOString();
    const activeUid = auth.currentUser?.uid || actor.uid;

    const updates: Record<string, any> = {
      status: nextActive ? 'active' : 'inactive',
      isActive: nextActive,
      updatedAt: now,
      updatedBy: activeUid
    };

    if (!nextActive) {
      updates.isFeatured = false;
      updates.featured = false;
      updates.featuredOrder = null;
      updates.featuredRank = null;
    }

    await updateDoc(doc(db, 'desks', desk.id), updates);

    await recordDeskActivityLog({
      actor,
      action: nextActive ? 'Activated desk' : 'Deactivated desk',
      deskId: desk.id,
      deskName: desk.name,
      summary: nextActive
        ? `Reactivated ${desk.name}; existing memberships preserved`
        : `Deactivated ${desk.name}; hidden from new discovery while preserving memberships`
    });
  },

  async setDeskFeaturedConfig(
    desk: GroupTeam,
    isFeatured: boolean,
    featuredOrder: number | null,
    actor: AdminActor
  ): Promise<void> {
    if (isSoftDeletedDesk(desk)) {
      throw new Error('Archived desks cannot be featured. Restore the desk first.');
    }
    const deskIsActive = desk.status !== 'inactive' && desk.status !== 'archived' && desk.isActive !== false;
    if (isFeatured && !deskIsActive) {
      throw new Error('Inactive desks cannot be featured. Activate the desk first.');
    }

    let resolvedOrder: number | null = null;
    if (isFeatured) {
      if (featuredOrder === null || !Number.isInteger(featuredOrder) || featuredOrder < 0) {
        throw new Error('Featured display order must be a non-negative integer.');
      }
      resolvedOrder = featuredOrder;
    }

    const now = new Date().toISOString();
    const activeUid = auth.currentUser?.uid || actor.uid;

    await updateDoc(doc(db, 'desks', desk.id), {
      isFeatured,
      featured: isFeatured,
      featuredOrder: resolvedOrder,
      featuredRank: resolvedOrder,
      updatedAt: now,
      updatedBy: activeUid
    });

    await recordDeskActivityLog({
      actor,
      action: isFeatured ? 'Featured desk updated' : 'Disabled featured desk',
      deskId: desk.id,
      deskName: desk.name,
      summary: isFeatured
        ? `Featured enabled at display order #${resolvedOrder}`
        : `Removed ${desk.name} from featured desks`
    });
  },

  async reorderFeaturedDesks(
    orderedItems: Array<{ desk: GroupTeam; featuredOrder: number }>,
    actor: AdminActor
  ): Promise<void> {
    if (orderedItems.length === 0) return;

    const batch = writeBatch(db);
    const now = new Date().toISOString();
    const activeUid = auth.currentUser?.uid || actor.uid;

    orderedItems.forEach(({ desk, featuredOrder }) => {
      if (!Number.isInteger(featuredOrder) || featuredOrder < 0) {
        throw new Error(`Invalid featured order for ${desk.name}. Must be a non-negative integer.`);
      }
      if (!isActiveOfficialDesk(desk)) {
        throw new Error(`Only active, non-deleted desks can remain featured (${desk.name}).`);
      }
      batch.update(doc(db, 'desks', desk.id), {
        isFeatured: true,
        featured: true,
        featuredOrder,
        featuredRank: featuredOrder,
        updatedAt: now,
        updatedBy: activeUid
      });
    });

    await batch.commit();

    await recordDeskActivityLog({
      actor,
      action: 'Updated featured desk order',
      deskId: orderedItems[0].desk.id,
      deskName: `${orderedItems.length} Featured Desk${orderedItems.length === 1 ? '' : 's'}`,
      summary: orderedItems.map(i => `#${i.featuredOrder} ${i.desk.name}`).join(', ')
    });
  },

  async softDeleteDesk(desk: GroupTeam, actor: AdminActor): Promise<void> {
    if (isSoftDeletedDesk(desk)) return;

    const now = new Date().toISOString();
    const activeUid = auth.currentUser?.uid || actor.uid;

    // Soft deletion ONLY: preserves status/isActive, memberships, requests, and workspace history
    await updateDoc(doc(db, 'desks', desk.id), {
      isDeleted: true,
      deletedAt: now,
      deletedBy: activeUid,
      isFeatured: false,
      featured: false,
      featuredOrder: null,
      featuredRank: null,
      updatedAt: now,
      updatedBy: activeUid
    });

    await recordDeskActivityLog({
      actor,
      action: 'Archived (soft-deleted) desk',
      deskId: desk.id,
      deskName: desk.name,
      summary: `Soft-deleted ${desk.name}; hidden from discovery while preserving all memberships and workspace history`
    });
  },

  async restoreDesk(desk: GroupTeam, actor: AdminActor): Promise<void> {
    if (!isSoftDeletedDesk(desk)) return;

    const now = new Date().toISOString();
    const activeUid = auth.currentUser?.uid || actor.uid;
    const willBeVisible = desk.status !== 'inactive' && desk.status !== 'archived' && desk.isActive !== false;

    await updateDoc(doc(db, 'desks', desk.id), {
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      updatedAt: now,
      updatedBy: activeUid
    });

    await recordDeskActivityLog({
      actor,
      action: 'Restored archived desk',
      deskId: desk.id,
      deskName: desk.name,
      summary: willBeVisible
        ? `Restored ${desk.name} and re-enabled Active discovery visibility`
        : `Restored ${desk.name} as Inactive (remains hidden until activated)`
    });
  },

  async getAllDesks(): Promise<GroupTeam[]> {
    try {
      const snap = await getDocs(collection(db, 'desks'));
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as GroupTeam));
    } catch (err) {
      console.warn('Firestore getAllDesks error:', err);
      return [];
    }
  },

  async getDeskById(deskId: string): Promise<GroupTeam | null> {
    try {
      const snap = await getDoc(doc(db, 'desks', deskId));
      return snap.exists()
        ? ({ id: snap.id, ...snap.data() } as GroupTeam)
        : null;
    } catch (err) {
      console.warn('Firestore getDeskById error:', err);
      return null;
    }
  },

  async createDesk(deskData: GroupTeam, adminUid: string): Promise<void> {
    await setDoc(doc(db, 'desks', deskData.id), {
      ...deskData,
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: adminUid,
      createdAt: deskData.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: adminUid
    });
  },

  async updateDesk(deskId: string, fields: Partial<GroupTeam>): Promise<void> {
    await updateDoc(doc(db, 'desks', deskId), {
      ...fields,
      updatedAt: new Date().toISOString()
    });
  }
};
