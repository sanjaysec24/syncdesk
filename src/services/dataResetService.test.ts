import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  filterTestCandidates,
  removeUserFromGroupMembers,
  validateResetSafeguards
} from './dataResetService';
import { GroupTeam, User } from '../types';

describe('dataResetService Safeguard & Filtering Tests', () => {
  it('strictly excludes Admin accounts from test candidates', () => {
    const adminUids = new Set(['admin-1', 'super-admin-uid']);
    const mockUsers: Partial<User>[] = [
      { id: 'admin-1', role: 'admin', fullName: 'Admin User', email: 'admin@sec.edu' },
      { id: 'super-admin-uid', role: 'admin', fullName: 'Super Admin', email: 'superadmin@sec.edu' },
      { id: 'student-1', role: 'student', fullName: 'Student Test', email: 'student@sec.edu', department: 'CSE' },
      { id: 'faculty-1', role: 'faculty', fullName: 'Faculty Test', email: 'faculty@sec.edu', department: 'ECE' }
    ];

    const candidates = filterTestCandidates(mockUsers as User[], adminUids);
    assert.equal(candidates.length, 2);
    assert.deepEqual(candidates.map(c => c.uid).sort(), ['faculty-1', 'student-1']);
    assert.equal(candidates.every(c => c.role === 'student' || c.role === 'faculty'), true);
  });

  it('throws a critical security error if an admin UID is passed to validateResetSafeguards', () => {
    const adminUids = new Set(['super-admin-uid']);
    const dangerousList = [
      { uid: 'student-1', email: 's@sec.edu', role: 'student' as const },
      { uid: 'super-admin-uid', email: 'superadmin@sec.edu', role: 'admin' as const }
    ];

    assert.throws(
      () => validateResetSafeguards(dangerousList, adminUids),
      /CRITICAL SECURITY ABORT/
    );
  });

  it('safely removes test user from shared group members without deleting the group or modifying other members', () => {
    const mockGroup: Partial<GroupTeam> = {
      id: 'grp-1',
      name: 'Robotics Core Team',
      category: 'Capstone Project',
      deskId: 'desk-idea-lab',
      leaderId: 'faculty-leader-uid',
      members: ['faculty-leader-uid', 'student-test-1', 'student-test-2', 'student-genuine-3'],
      status: 'active',
      isDeleted: false,
      createdBy: 'faculty-leader-uid',
      createdAt: ''
    };

    const { updatedMembers, needsReassignment } = removeUserFromGroupMembers(mockGroup as GroupTeam, 'student-test-1');
    assert.equal(updatedMembers.length, 3);
    assert.deepEqual(updatedMembers, ['faculty-leader-uid', 'student-test-2', 'student-genuine-3']);
    assert.equal(needsReassignment, false);
  });

  it('flags needsReassignment when the removed user was the group leader', () => {
    const mockGroup: Partial<GroupTeam> = {
      id: 'grp-2',
      name: 'Student Project Group',
      category: 'Capstone Project',
      deskId: 'desk-idea-lab',
      leaderId: 'student-test-1',
      members: ['student-test-1', 'student-genuine-3'],
      status: 'active',
      isDeleted: false,
      createdBy: 'student-test-1',
      createdAt: ''
    };

    const { updatedMembers, needsReassignment } = removeUserFromGroupMembers(mockGroup as GroupTeam, 'student-test-1');
    assert.equal(updatedMembers.length, 1);
    assert.deepEqual(updatedMembers, ['student-genuine-3']);
    assert.equal(needsReassignment, true);
  });
});
