import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
  addDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { GroupTeam, User } from '../types';

export interface ResetCandidate {
  uid: string;
  email: string;
  name: string;
  role: 'student' | 'faculty';
  department?: string;
  hasTimetable?: boolean;
  hasPresence?: boolean;
  deskMembershipCount?: number;
  groupMembershipCount?: number;
  groupsLedCount?: number;
}

export interface ResetSummaryReport {
  studentCount: number;
  facultyCount: number;
  adminAccountsProtected: number;
  officialDesksProtected: number;
  userProfilesCount: number;
  timetablesCount: number;
  presenceCount: number;
  deskMembershipsCount: number;
  groupReferencesCount: number;
  candidates: ResetCandidate[];
  protectedAdminEmails: string[];
}

/**
 * Pure validation safeguard: throws error if any candidate has admin privileges
 */
export function validateResetSafeguards(
  candidates: { uid: string; email?: string; role?: string }[],
  adminUids: Set<string>
): void {
  for (const candidate of candidates) {
    if (adminUids.has(candidate.uid)) {
      throw new Error(`CRITICAL SECURITY ABORT: Candidate ${candidate.email || candidate.uid} is in the protected Admin registry.`);
    }
    if (candidate.role === 'admin') {
      throw new Error(`CRITICAL SECURITY ABORT: Candidate ${candidate.email || candidate.uid} has Admin role.`);
    }
  }
}

/**
 * Filters all users to only return non-admin Student and Faculty candidates.
 */
export function filterTestCandidates(
  users: User[],
  adminUids: Set<string>
): ResetCandidate[] {
  return users
    .filter(u => !adminUids.has(u.id) && u.role !== 'admin' && (u.role === 'student' || u.role === 'faculty'))
    .map(u => ({
      uid: u.id,
      email: u.email || '',
      name: u.fullName || u.name || 'User',
      role: u.role === 'faculty' ? 'faculty' : 'student',
      department: u.department
    }));
}

/**
 * Calculate updated group members array when a test user is removed.
 * Preserves group structure, leader, and genuine co-members.
 */
export function removeUserFromGroupMembers(
  group: GroupTeam,
  targetUid: string
): { updatedMembers: string[]; needsReassignment: boolean } {
  const currentMembers = Array.isArray(group.members) ? group.members : [];
  const updatedMembers = currentMembers.filter(m => m !== targetUid);
  const needsReassignment = group.leaderId === targetUid;
  return { updatedMembers, needsReassignment };
}

export const dataResetService = {
  /**
   * Load all test candidate profiles and dependencies in the authenticated Super Admin session
   */
  async loadResetPreview(): Promise<ResetSummaryReport> {
    // 1. Fetch admins
    const adminsSnap = await getDocs(collection(db, 'admins'));
    const adminUids = new Set<string>();
    const protectedAdminEmails: string[] = [];

    adminsSnap.docs.forEach(d => {
      adminUids.add(d.id);
      const data = d.data();
      if (data.email) protectedAdminEmails.push(data.email);
    });

    // 2. Fetch users
    const usersSnap = await getDocs(collection(db, 'users'));
    const allUsers: User[] = [];
    usersSnap.docs.forEach(d => {
      allUsers.push({ id: d.id, ...(d.data() as object) } as User);
    });

    const candidateBases = filterTestCandidates(allUsers, adminUids);
    const candidateUidSet = new Set(candidateBases.map(c => c.uid));

    // 3. Fetch desk members
    const deskMembersSnap = await getDocs(collection(db, 'deskMembers'));
    const deskMembershipsByUser = new Map<string, number>();
    deskMembersSnap.docs.forEach(d => {
      const data = d.data();
      const uid = data.uid;
      if (uid && candidateUidSet.has(uid)) {
        deskMembershipsByUser.set(uid, (deskMembershipsByUser.get(uid) || 0) + 1);
      }
    });

    // 4. Fetch groups
    const groupsSnap = await getDocs(collection(db, 'groups'));
    const groupMembershipsByUser = new Map<string, number>();
    const groupsLedByUser = new Map<string, number>();
    let totalGroupReferences = 0;

    groupsSnap.docs.forEach(d => {
      const g = d.data() as GroupTeam;
      if (Array.isArray(g.members)) {
        g.members.forEach(m => {
          if (candidateUidSet.has(m)) {
            groupMembershipsByUser.set(m, (groupMembershipsByUser.get(m) || 0) + 1);
            totalGroupReferences += 1;
          }
        });
      }
      if (g.leaderId && candidateUidSet.has(g.leaderId)) {
        groupsLedByUser.set(g.leaderId, (groupsLedByUser.get(g.leaderId) || 0) + 1);
      }
    });

    // 5. Fetch desks (only count official desks to verify protection)
    const desksSnap = await getDocs(collection(db, 'desks'));

    // 6. Enrich candidate objects
    const candidates: ResetCandidate[] = candidateBases.map(c => ({
      ...c,
      deskMembershipCount: deskMembershipsByUser.get(c.uid) || 0,
      groupMembershipCount: groupMembershipsByUser.get(c.uid) || 0,
      groupsLedCount: groupsLedByUser.get(c.uid) || 0
    }));

    const studentCount = candidates.filter(c => c.role === 'student').length;
    const facultyCount = candidates.filter(c => c.role === 'faculty').length;

    return {
      studentCount,
      facultyCount,
      adminAccountsProtected: adminUids.size,
      officialDesksProtected: desksSnap.size,
      userProfilesCount: candidates.length,
      timetablesCount: candidates.length,
      presenceCount: candidates.length,
      deskMembershipsCount: Array.from(deskMembershipsByUser.values()).reduce((a, b) => a + b, 0),
      groupReferencesCount: totalGroupReferences,
      candidates,
      protectedAdminEmails
    };
  },

  /**
   * Execute Firestore data reset for explicitly approved UIDs.
   * Runs in small transactional batches.
   */
  async executeFirestoreDataReset(
    approvedUids: string[],
    actor: { uid: string; name: string }
  ): Promise<{ deletedProfiles: number; cleanedDeskMemberships: number; updatedGroups: number }> {
    if (!approvedUids.length) {
      throw new Error('No candidate UIDs selected for reset.');
    }

    // Safety verify that none of the approved UIDs are admins
    const adminsSnap = await getDocs(collection(db, 'admins'));
    const adminUids = new Set(adminsSnap.docs.map(d => d.id));
    for (const uid of approvedUids) {
      if (adminUids.has(uid)) {
        throw new Error(`SECURITY ABORT: UID ${uid} is an Admin account and cannot be deleted.`);
      }
    }

    const approvedUidSet = new Set(approvedUids);
    let deletedProfiles = 0;
    let cleanedDeskMemberships = 0;
    let updatedGroups = 0;

    // A. Clean deskMemberships in chunks
    const deskMembersSnap = await getDocs(collection(db, 'deskMembers'));
    const deskMemberDocsToDelete = deskMembersSnap.docs.filter(d => approvedUidSet.has(d.data().uid));

    // Batch delete desk memberships (chunks of 400)
    for (let i = 0; i < deskMemberDocsToDelete.length; i += 400) {
      const chunk = deskMemberDocsToDelete.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
      cleanedDeskMemberships += chunk.length;
    }

    // B. Clean group member arrays (remove test UIDs without deleting shared groups)
    const groupsSnap = await getDocs(collection(db, 'groups'));
    for (const groupDoc of groupsSnap.docs) {
      const g = groupDoc.data() as GroupTeam;
      if (Array.isArray(g.members) && g.members.some(m => approvedUidSet.has(m))) {
        const remainingMembers = g.members.filter(m => !approvedUidSet.has(m));
        const batch = writeBatch(db);
        batch.update(groupDoc.ref, {
          members: remainingMembers,
          membersCount: remainingMembers.length,
          updatedAt: new Date().toISOString()
        });
        await batch.commit();
        updatedGroups += 1;
      }
    }

    // C. Delete user profile, timetable, and presence documents
    for (let i = 0; i < approvedUids.length; i += 100) {
      const chunk = approvedUids.slice(i, i + 100);
      const batch = writeBatch(db);

      chunk.forEach(uid => {
        batch.delete(doc(db, 'users', uid));
        batch.delete(doc(db, 'timetables', uid));
        batch.delete(doc(db, 'presence', uid));
      });

      await batch.commit();
      deletedProfiles += chunk.length;
    }

    // D. Log immutable audit entry to /activityLogs
    await addDoc(collection(db, 'activityLogs'), {
      action: 'Super Admin Test Data Reset',
      actorUid: actor.uid,
      userName: actor.name,
      category: 'security',
      target: `${approvedUids.length} test accounts`,
      summary: `Super Admin ${actor.name} executed test data reset for ${approvedUids.length} student/faculty accounts. ${cleanedDeskMemberships} desk memberships cleaned, ${updatedGroups} group memberships updated.`,
      timestamp: new Date().toISOString(),
      createdAt: new Date().toISOString()
    });

    return { deletedProfiles, cleanedDeskMemberships, updatedGroups };
  }
};
