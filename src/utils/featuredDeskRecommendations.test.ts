import test from 'node:test';
import assert from 'node:assert/strict';
import { GroupTeam } from '../types';
import {
  clearAllFeaturedPopupDismissedInSession,
  clearFeaturedPopupDismissedInSession,
  isActiveEligibleDesk,
  isFeaturedOfficialDesk,
  isFeaturedPopupDismissedInSession,
  markFeaturedPopupDismissedInSession,
  selectFeaturedRecommendedDesks
} from './featuredDeskRecommendations';

const makeDesk = (overrides: Partial<GroupTeam> & { id: string; name: string }): GroupTeam => ({
  description: 'Campus collaboration workspace',
  category: 'AICTE Idea Lab',
  leaderId: 'admin-1',
  membersCount: 10,
  meetingTime: 'Mon & Wed 4:00 PM',
  room: 'Idea Lab 101',
  avatar: '',
  members: [],
  joiningPolicy: 'open',
  status: 'active',
  isActive: true,
  ...overrides
});

class MockStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

test('selectFeaturedRecommendedDesks returns empty when user already has joined desk', () => {
  const desks = [
    makeDesk({ id: 'd1', name: 'Robotics Club', isFeatured: true, featuredOrder: 1 }),
    makeDesk({ id: 'd2', name: 'AI Research Cell', isFeatured: true, featuredOrder: 2 })
  ];

  const resultFromJoinedIds = selectFeaturedRecommendedDesks({
    desks,
    uid: 'user-1',
    joinedDeskIds: ['d1']
  });
  assert.deepEqual(resultFromJoinedIds, []);

  const desksWithMember = [
    makeDesk({ id: 'd1', name: 'Robotics Club', members: ['user-1'], isFeatured: true }),
    makeDesk({ id: 'd2', name: 'AI Research Cell', isFeatured: true })
  ];
  const resultFromMembers = selectFeaturedRecommendedDesks({
    desks: desksWithMember,
    uid: 'user-1',
    joinedDeskIds: []
  });
  assert.deepEqual(resultFromMembers, []);
});

test('selectFeaturedRecommendedDesks prioritizes featured active desks ordered by featuredOrder and limits to 2', () => {
  const desks = [
    makeDesk({ id: 'd1', name: 'Regular Open Desk', isFeatured: false, membersCount: 50 }),
    makeDesk({ id: 'd2', name: 'Featured Second', isFeatured: true, featuredOrder: 2 }),
    makeDesk({ id: 'd3', name: 'Featured First', isFeatured: true, featuredOrder: 1 }),
    makeDesk({ id: 'd4', name: 'Featured Third', isFeatured: true, featuredOrder: 3 })
  ];

  const result = selectFeaturedRecommendedDesks({
    desks,
    uid: 'user-1',
    joinedDeskIds: []
  });

  assert.equal(result.length, 2);
  assert.deepEqual(
    result.map(d => d.id),
    ['d3', 'd2']
  );
});

test('selectFeaturedRecommendedDesks excludes deleted, archived, inactive, suspended, restricted, and rejected desks', () => {
  const desks = [
    makeDesk({ id: 'd-deleted', name: 'Deleted', isDeleted: true, isFeatured: true }),
    makeDesk({ id: 'd-archived', name: 'Archived', status: 'archived', isFeatured: true }),
    makeDesk({ id: 'd-inactive', name: 'Inactive', isActive: false, isFeatured: true }),
    makeDesk({ id: 'd-suspended', name: 'Suspended', isSuspended: true, isFeatured: true }),
    makeDesk({ id: 'd-restricted', name: 'Restricted', joiningPolicy: 'restricted', isFeatured: true }),
    makeDesk({ id: 'd-rejected', name: 'Rejected', joiningPolicy: 'approval', isFeatured: true }),
    makeDesk({ id: 'd-valid', name: 'Valid Lab', joiningPolicy: 'approval', isFeatured: true })
  ];

  assert.equal(isActiveEligibleDesk(desks[0]), false);
  assert.equal(isFeaturedOfficialDesk(desks[1]), false);

  const result = selectFeaturedRecommendedDesks({
    desks,
    uid: 'user-1',
    joinedDeskIds: [],
    rejectedDeskIds: ['d-rejected']
  });

  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'd-valid');
});

test('selectFeaturedRecommendedDesks falls back to active joinable desks when none are marked featured', () => {
  const desks = [
    makeDesk({ id: 'd-approval', name: 'Approval Desk', joiningPolicy: 'approval', membersCount: 40 }),
    makeDesk({ id: 'd-open-small', name: 'Open Small', joiningPolicy: 'open', membersCount: 5 }),
    makeDesk({ id: 'd-open-large', name: 'Open Large', joiningPolicy: 'open', membersCount: 25 })
  ];

  const result = selectFeaturedRecommendedDesks({
    desks,
    uid: 'user-1',
    joinedDeskIds: []
  });

  assert.equal(result.length, 2);
  assert.deepEqual(
    result.map(d => d.id),
    ['d-open-large', 'd-open-small']
  );
});

test('selectFeaturedRecommendedDesks returns empty when desk joining is restricted on user account', () => {
  const desks = [makeDesk({ id: 'd1', name: 'Open Desk', isFeatured: true })];

  const result = selectFeaturedRecommendedDesks({
    desks,
    uid: 'user-1',
    joinedDeskIds: [],
    deskJoinRestricted: true
  });

  assert.deepEqual(result, []);
});

test('session dismissal helpers isolate per user and reset cleanly on fresh login/logout', () => {
  const storage = new MockStorage();

  assert.equal(isFeaturedPopupDismissedInSession('u1', storage), false);
  markFeaturedPopupDismissedInSession('u1', storage);
  assert.equal(isFeaturedPopupDismissedInSession('u1', storage), true);
  assert.equal(isFeaturedPopupDismissedInSession('u2', storage), false);

  clearFeaturedPopupDismissedInSession('u1', storage);
  assert.equal(isFeaturedPopupDismissedInSession('u1', storage), false);

  markFeaturedPopupDismissedInSession('u1', storage);
  markFeaturedPopupDismissedInSession('u2', storage);
  clearAllFeaturedPopupDismissedInSession(storage);
  assert.equal(isFeaturedPopupDismissedInSession('u1', storage), false);
  assert.equal(isFeaturedPopupDismissedInSession('u2', storage), false);
});
