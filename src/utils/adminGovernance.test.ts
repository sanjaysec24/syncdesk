import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUserGovernanceUpdate,
  computeAdminAnalyticsStats,
  isUserAccountDeactivated
} from './adminGovernance';
import { GroupTeam, User } from '../types';

const makeUser = (overrides: Partial<User>): User => ({
  id: 'u-1',
  name: 'Student One',
  email: 'student1@saveetha.ac.in',
  role: 'student',
  avatar: '',
  department: 'CSE',
  status: 'free',
  timetableSubmitted: true,
  profileCompleted: true,
  ...overrides
});

const makeDesk = (overrides: Partial<GroupTeam>): GroupTeam => ({
  id: 'desk-1',
  name: 'Idea Lab',
  description: 'Makerspace',
  category: 'AICTE Idea Lab',
  leaderId: 'admin-1',
  membersCount: 0,
  meetingTime: '',
  room: 'Lab 1',
  avatar: '',
  members: [],
  ...overrides
});

describe('buildUserGovernanceUpdate & isUserAccountDeactivated', () => {
  it('builds deactivation payload with zero undefined fields', () => {
    const payload = buildUserGovernanceUpdate({
      adminUid: 'admin-1',
      nowIso: '2026-12-11T10:00:00.000Z',
      accountStatus: 'deactivated'
    });

    assert.equal(payload.accountStatus, 'deactivated');
    assert.equal(payload.isDisabled, true);
    assert.equal(payload.deactivatedAt, '2026-12-11T10:00:00.000Z');
    assert.equal(payload.deactivatedBy, 'admin-1');
    assert.equal(isUserAccountDeactivated(payload as any), true);
  });

  it('builds reactivation payload clearing deactivation timestamps cleanly with null', () => {
    const payload = buildUserGovernanceUpdate({
      adminUid: 'admin-1',
      nowIso: '2026-12-11T11:00:00.000Z',
      accountStatus: 'active'
    });

    assert.equal(payload.accountStatus, 'active');
    assert.equal(payload.isDisabled, false);
    assert.equal(payload.deactivatedAt, null);
    assert.equal(payload.deactivatedBy, null);
  });

  it('omits restrictionReason when blank instead of emitting undefined', () => {
    const payload = buildUserGovernanceUpdate({
      adminUid: 'admin-1',
      nowIso: '2026-12-11T12:00:00.000Z',
      restrictions: {
        deskJoinRestricted: true,
        messagingRestricted: false,
        restrictionReason: '   '
      }
    });

    assert.equal(payload.restrictions.deskJoinRestricted, true);
    assert.equal(payload.restrictions.messagingRestricted, false);
    assert.equal('restrictionReason' in payload.restrictions, false);
  });
});

describe('computeAdminAnalyticsStats', () => {
  it('excludes deleted users and deduplicates deskMembers vs legacy desk.members', () => {
    const nowMs = Date.parse('2026-12-11T12:00:00.000Z');
    const users: User[] = [
      makeUser({ id: 's1', role: 'student' }),
      makeUser({ id: 's2', role: 'student', isDeleted: true }),
      makeUser({
        id: 'f1',
        role: 'faculty',
        accountStatus: 'deactivated',
        isDisabled: true,
        restrictions: { deskJoinRestricted: true, messagingRestricted: false }
      }),
      makeUser({ id: 'admin-1', role: 'admin' })
    ];

    const desks: GroupTeam[] = [
      makeDesk({ id: 'd1', name: 'Robotics', members: ['s1', 's2', 'f1'], isActive: true }),
      makeDesk({ id: 'd2', name: 'Old Desk', isDeleted: true, deletedAt: '2026-11-01T00:00:00.000Z' })
    ];

    const memberships = [
      { deskId: 'd1', uid: 's1', status: 'active', joinedAt: '2026-12-10T10:00:00.000Z' },
      { deskId: 'd1', uid: 'f1', status: 'pending', requestedAt: '2026-12-10T11:00:00.000Z' },
      { deskId: 'd1', uid: 's2', status: 'active', joinedAt: '2026-12-09T10:00:00.000Z' }
    ];

    const stats = computeAdminAnalyticsStats({
      users,
      desks,
      memberships,
      activityLogs: [
        {
          id: 'log-1',
          userName: 'Admin',
          userAvatar: '',
          action: 'Approved',
          target: 's1',
          timestamp: '2026-12-10T12:00:00.000Z',
          category: 'admin'
        },
        {
          id: 'log-2',
          userName: 'Admin',
          userAvatar: '',
          action: 'Old',
          target: 'x',
          timestamp: '2026-10-01T12:00:00.000Z',
          category: 'admin'
        }
      ],
      dateRange: 'all',
      nowMs
    });

    assert.equal(stats.totalStudents, 1);
    assert.equal(stats.totalFaculty, 1);
    assert.equal(stats.deactivatedUsers, 1);
    assert.equal(stats.restrictedUsers, 1);
    assert.equal(stats.totalDesks, 1);
    assert.equal(stats.archivedDesks, 1);
    assert.equal(stats.activeMemberships, 1);
    assert.equal(stats.pendingMemberships, 1);
    assert.equal(stats.filteredLogsCount, 2);
    assert.equal(stats.deskPopularity[0]?.membersCount, 1);

    const sevenDayStats = computeAdminAnalyticsStats({
      users,
      desks,
      memberships,
      activityLogs: [
        {
          id: 'log-1',
          userName: 'Admin',
          userAvatar: '',
          action: 'Approved',
          target: 's1',
          timestamp: '2026-12-10T12:00:00.000Z',
          category: 'admin'
        },
        {
          id: 'log-2',
          userName: 'Admin',
          userAvatar: '',
          action: 'Old',
          target: 'x',
          timestamp: '2026-10-01T12:00:00.000Z',
          category: 'admin'
        }
      ],
      dateRange: '7days',
      nowMs
    });

    assert.equal(sevenDayStats.filteredLogsCount, 1);
  });
});
