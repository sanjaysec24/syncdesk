import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterGroupsForDesk,
  getEligibleDeskMembersForGroup,
  getGroupParentDeskId,
  getLeaveGroupError,
  isGroupLeader,
  isSafeExternalUrl,
  normalizeTelPhone,
  normalizeWhatsAppUrl,
  validateLeadershipTransfer
} from './groupGovernance';
import { GroupTeam, User } from '../types';

const makeUser = (overrides: Partial<User> = {}): User => ({
  id: 'u-1',
  name: 'Alice Student',
  email: 'alice@sec.edu',
  role: 'student',
  department: 'CSE',
  avatar: '',
  status: 'free',
  timetableSubmitted: true,
  profileCompleted: true,
  ...overrides
});

const makeGroup = (overrides: Partial<GroupTeam> = {}): GroupTeam => ({
  id: 'g-1',
  name: 'Drone Squad',
  description: 'Autonomous drones',
  category: 'AICTE Idea Lab',
  leaderId: 'u-leader',
  createdBy: 'u-leader',
  membersCount: 2,
  meetingTime: 'Wed 3 PM',
  room: 'Pod 1',
  avatar: '',
  members: ['u-leader', 'u-member'],
  deskId: 'desk-1',
  groupStatus: 'approved',
  status: 'active',
  ...overrides
});

test('filterGroupsForDesk strictly isolates groups per parent Desk and enforces visibility/status rules', () => {
  const groups: GroupTeam[] = [
    makeGroup({ id: 'g-1', deskId: 'desk-1', groupStatus: 'approved' }),
    makeGroup({ id: 'g-2', deskId: 'desk-2', groupStatus: 'approved' }),
    makeGroup({ id: 'g-3', parentDeskId: 'desk-1', deskId: undefined, groupStatus: 'pending', leaderId: 'u-viewer', createdBy: 'u-viewer', members: ['u-viewer'] }),
    makeGroup({ id: 'g-4', deskId: 'desk-1', groupStatus: 'pending', leaderId: 'u-other', createdBy: 'u-other', members: ['u-other'] }),
    makeGroup({ id: 'g-5', deskId: 'desk-1', groupStatus: 'approved', visibility: 'private', members: ['u-leader'] }),
    makeGroup({ id: 'g-6', deskId: 'desk-1', groupStatus: 'rejected', leaderId: 'u-viewer', createdBy: 'u-viewer', members: ['u-viewer'] }),
    makeGroup({ id: 'g-7', deskId: 'desk-1', isDeleted: true })
  ];

  const desk1ForViewer = filterGroupsForDesk(groups, 'desk-1', 'u-viewer');
  assert.deepEqual(desk1ForViewer.map(g => g.id), ['g-1', 'g-3']);

  const desk1WithRejected = filterGroupsForDesk(groups, 'desk-1', 'u-viewer', {
    includeRejectedForCreator: true
  });
  assert.deepEqual(desk1WithRejected.map(g => g.id), ['g-1', 'g-3', 'g-6']);

  const desk2ForViewer = filterGroupsForDesk(groups, 'desk-2', 'u-viewer');
  assert.deepEqual(desk2ForViewer.map(g => g.id), ['g-2']);
  assert.equal(getGroupParentDeskId(groups[2]), 'desk-1');
});

test('getEligibleDeskMembersForGroup excludes existing members, deactivated users, and supports name/ID search', () => {
  const deskUsers: User[] = [
    makeUser({ id: 'u-leader', name: 'Leader One', regNumber: '211423104001' }),
    makeUser({ id: 'u-2', name: 'Priya Dharshini', regNumber: '211423104099', department: 'AI & DS' }),
    makeUser({ id: 'u-3', name: 'Dr. Ramesh', role: 'faculty', employeeId: 'FAC-108', department: 'ECE' }),
    makeUser({ id: 'u-4', name: 'Deactivated User', accountStatus: 'deactivated' })
  ];

  const allCandidates = getEligibleDeskMembersForGroup(deskUsers, ['u-leader']);
  assert.deepEqual(allCandidates.map(u => u.id), ['u-3', 'u-2']);

  const byReg = getEligibleDeskMembersForGroup(deskUsers, ['u-leader'], '104099');
  assert.deepEqual(byReg.map(u => u.id), ['u-2']);

  const byFac = getEligibleDeskMembersForGroup(deskUsers, ['u-leader'], 'fac-108');
  assert.deepEqual(byFac.map(u => u.id), ['u-3']);
});

test('leader cannot leave before transferring leadership and leadership transfer checks membership', () => {
  const group = makeGroup({ leaderId: 'u-leader', members: ['u-leader', 'u-2'] });

  assert.equal(isGroupLeader(group, 'u-leader'), true);
  assert.ok(getLeaveGroupError(group, 'u-leader')?.includes('transfer leadership'));
  assert.equal(getLeaveGroupError(group, 'u-2'), null);

  assert.ok(validateLeadershipTransfer(group, 'u-2', 'u-2')?.includes('Only the current Group Leader'));
  assert.ok(validateLeadershipTransfer(group, 'u-leader', 'u-outsider')?.includes('existing active member'));
  assert.equal(validateLeadershipTransfer(group, 'u-leader', 'u-2'), null);
});

test('normalizeTelPhone, normalizeWhatsAppUrl, and isSafeExternalUrl handle valid and invalid inputs safely', () => {
  assert.equal(normalizeTelPhone('+91 98765 43210'), '+919876543210');
  assert.equal(normalizeTelPhone('9876543210'), '9876543210');
  assert.equal(normalizeTelPhone('0000000000'), null);
  assert.equal(normalizeTelPhone('12345'), null);

  assert.equal(normalizeWhatsAppUrl('9876543210', null), 'https://wa.me/919876543210');
  assert.equal(normalizeWhatsAppUrl('+91 98765-43210', null), 'https://wa.me/919876543210');
  assert.equal(normalizeWhatsAppUrl(undefined, '09876543210'), 'https://wa.me/919876543210');
  assert.equal(normalizeWhatsAppUrl('+1 415 555 2671', null), 'https://wa.me/14155552671');
  assert.equal(normalizeWhatsAppUrl('invalid', ''), null);

  assert.equal(isSafeExternalUrl('https://github.com/org/repo'), true);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
});
