import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentRecentActivities,
  computeStudentDashboardOverview,
  formatActivityDateTime
} from './studentDashboard';
import { GroupTeam } from '../types';

const sampleDesk: GroupTeam = {
  id: 'desk-idealab',
  name: 'AICTE Idea Lab',
  description: 'A workspace is specified for the idealab members.',
  department: 'All Departments',
  category: 'AICTE Idea Lab',
  leaderId: 'admin-1',
  membersCount: 11,
  meetingTime: 'Flexible',
  room: 'Idea Lab',
  avatar: '',
  members: ['stu-1']
};

test('computeStudentDashboardOverview computes real desk count, member count, pending count, and Ready timetable status', () => {
  const overview = computeStudentDashboardOverview({
    myDesks: [sampleDesk],
    pendingCount: 2,
    currentUser: {
      id: 'stu-1',
      timetableCompleted: true,
      timetableStatus: 'FINALIZED'
    },
    timetableRecord: {
      uid: 'stu-1',
      status: 'FINALIZED',
      updatedAt: '2026-12-10T11:02:00.000Z'
    }
  });

  assert.equal(overview.myDesksCount, 1);
  assert.equal(overview.deskMembersCount, 11);
  assert.equal(overview.pendingRequestsCount, 2);
  assert.equal(overview.isTimetableReady, true);
  assert.equal(overview.timetableStatusLabel, 'Ready');
});

test('computeStudentDashboardOverview distinguishes Draft and Pending timetable states accurately', () => {
  const draftOverview = computeStudentDashboardOverview({
    myDesks: [],
    pendingCount: 0,
    currentUser: { id: 'stu-1', timetableCompleted: false, timetableStatus: 'DRAFT' },
    timetableRecord: { uid: 'stu-1', status: 'DRAFT' }
  });
  assert.equal(draftOverview.isTimetableReady, false);
  assert.equal(draftOverview.timetableStatusLabel, 'Draft');

  const pendingOverview = computeStudentDashboardOverview({
    myDesks: [],
    pendingCount: 0,
    currentUser: { id: 'stu-1', timetableCompleted: false },
    timetableRecord: null
  });
  assert.equal(pendingOverview.isTimetableReady, false);
  assert.equal(pendingOverview.timetableStatusLabel, 'Pending');
});

test('buildStudentRecentActivities aggregates only genuine student events sorted newest first', () => {
  const items = buildStudentRecentActivities({
    studentUid: 'stu-1',
    myDesks: [sampleDesk],
    joinedAtByDeskId: { 'desk-idealab': '2026-12-12T07:44:00.000Z' },
    timetableRecord: {
      uid: 'stu-1',
      status: 'FINALIZED',
      updatedAt: '2026-12-10T11:02:00.000Z'
    },
    activityLogs: [
      {
        id: 'log-other',
        actorUid: 'stu-999',
        userName: 'Other Student',
        userAvatar: '',
        action: 'Updated Profile',
        target: '',
        timestamp: '2026-12-15T10:00:00.000Z',
        category: 'profile'
      }
    ],
    notifications: [
      {
        id: 'notif-other',
        recipientUid: 'stu-999',
        title: 'Someone else alert',
        message: 'Ignore',
        timestamp: '2026-12-15T09:00:00.000Z',
        read: false,
        type: 'system'
      }
    ]
  });

  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'Joined AICTE Idea Lab');
  assert.equal(items[0].linkTo, '/desk/desk-idealab');
  assert.equal(items[0].iconType, 'desk');
  assert.equal(items[1].title, 'Timetable Updated');
  assert.equal(items[1].linkTo, '/student/timetable');
  assert.equal(items[1].iconType, 'timetable');
});

test('buildStudentRecentActivities returns empty array when no real events exist (zero mock data)', () => {
  const items = buildStudentRecentActivities({
    studentUid: 'stu-1',
    myDesks: [],
    joinedAtByDeskId: {},
    timetableRecord: null,
    activityLogs: [],
    notifications: []
  });

  assert.deepEqual(items, []);
});

test('formatActivityDateTime formats ISO strings cleanly and preserves fallback strings', () => {
  const formatted = formatActivityDateTime('2026-12-12T07:44:00.000Z');
  assert.ok(formatted.includes('2026'));
  assert.ok(formatted.includes('Dec'));
  assert.equal(formatActivityDateTime(''), 'Recently');
});
