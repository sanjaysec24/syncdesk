import test from 'node:test';
import assert from 'node:assert/strict';
import { computeGroupSmartAvailability } from './groupAvailability';
import { MemberAvailabilityRecord } from '../services/availabilityService';
import { User } from '../types';

const makeUser = (overrides: Partial<User> = {}): User => ({
  id: 'u-1',
  name: 'Member',
  email: 'm@sec.edu',
  role: 'student',
  department: 'CSE',
  avatar: '',
  status: 'free',
  phone: '9876543210',
  whatsappNumber: '9876543210',
  timetableSubmitted: true,
  timetableCompleted: true,
  profileCompleted: true,
  ...overrides
});

const MONDAY_P1 = new Date(2026, 2, 16, 8, 30, 0); // Monday 8:30 AM (inside P1 8:00-9:30)
const SUNDAY_AFTERNOON = new Date(2026, 2, 15, 14, 0, 0); // Sunday 2:00 PM
const MONDAY_LUNCH = new Date(2026, 2, 16, 12, 0, 0); // Monday 12:00 PM (between P2 and P3)

test('computeGroupSmartAvailability classifies Free, Busy, and Away strictly for current group members only', () => {
  const nowMs = MONDAY_P1.getTime();
  const records: MemberAvailabilityRecord[] = [
    // u-free: submitted timetable with no Monday P1 class, online presence, Free status => FREE
    {
      uid: 'u-free',
      fallbackRole: 'student',
      user: makeUser({ id: 'u-free', name: 'Free Online', status: 'free' }),
      timetable: {
        uid: 'u-free',
        role: 'student',
        classes: [{ subCode: 'CS101', subName: 'Algorithms', days: ['Tuesday'], slots: ['P1'] }]
      },
      presence: { uid: 'u-free', role: 'student', active: true, lastActiveAt: nowMs - 10_000, updatedAt: '' },
      userLoaded: true,
      timetableLoaded: true,
      presenceLoaded: true,
      userError: null,
      timetableError: null
    },
    // u-class: scheduled Monday P1 class => BUSY (even if status says free)
    {
      uid: 'u-class',
      fallbackRole: 'student',
      user: makeUser({ id: 'u-class', name: 'In Scheduled Class', status: 'free' }),
      timetable: {
        uid: 'u-class',
        role: 'student',
        classes: [{ subCode: 'AI202', subName: 'Neural Networks', days: ['Monday'], slots: ['P1'] }]
      },
      presence: { uid: 'u-class', role: 'student', active: true, lastActiveAt: nowMs - 5_000, updatedAt: '' },
      userLoaded: true,
      timetableLoaded: true,
      presenceLoaded: true,
      userError: null,
      timetableError: null
    },
    // u-no-tt: online but no submitted timetable => AWAY/UNAVAILABLE (never assumed Free!)
    {
      uid: 'u-no-tt',
      fallbackRole: 'student',
      user: makeUser({
        id: 'u-no-tt',
        name: 'No Timetable',
        status: 'free',
        timetableSubmitted: false,
        timetableCompleted: false
      }),
      timetable: null,
      presence: { uid: 'u-no-tt', role: 'student', active: true, lastActiveAt: nowMs - 5_000, updatedAt: '' },
      userLoaded: true,
      timetableLoaded: true,
      presenceLoaded: true,
      userError: null,
      timetableError: null
    },
    // u-stale: submitted timetable & free, but stale presence heartbeat (> 5 mins) => AWAY/OFFLINE
    {
      uid: 'u-stale',
      fallbackRole: 'faculty',
      user: makeUser({ id: 'u-stale', name: 'Offline Faculty', role: 'faculty', status: 'free' }),
      timetable: {
        uid: 'u-stale',
        role: 'faculty',
        facultyClasses: []
      },
      presence: { uid: 'u-stale', role: 'faculty', active: true, lastActiveAt: nowMs - 10 * 60_000, updatedAt: '' },
      userLoaded: true,
      timetableLoaded: true,
      presenceLoaded: true,
      userError: null,
      timetableError: null
    },
    // Non-group member should be completely ignored
    {
      uid: 'u-outsider',
      fallbackRole: 'student',
      user: makeUser({ id: 'u-outsider', name: 'Outsider', status: 'free' }),
      timetable: { uid: 'u-outsider', role: 'student', classes: [] },
      presence: { uid: 'u-outsider', role: 'student', active: true, lastActiveAt: nowMs, updatedAt: '' },
      userLoaded: true,
      timetableLoaded: true,
      presenceLoaded: true,
      userError: null,
      timetableError: null
    }
  ];

  const result = computeGroupSmartAvailability(
    records,
    ['u-free', 'u-class', 'u-no-tt', 'u-stale', 'u-free'],
    MONDAY_P1
  );

  assert.equal(result.isWithinScheduledHours, true);
  assert.equal(result.totalMembers, 4);
  assert.equal(result.freeCount, 1);
  assert.equal(result.busyCount, 1);
  assert.equal(result.awayCount, 2);
  assert.equal(result.freeMembers[0].uid, 'u-free');
  assert.equal(result.freeMembers[0].telHref, 'tel:9876543210');
  assert.equal(result.freeMembers[0].whatsappHref, 'https://wa.me/919876543210');
  assert.equal(result.busyMembers[0].uid, 'u-class');
  assert.ok(result.busyMembers[0].reason.includes('Neural Networks'));
  assert.deepEqual(
    result.awayMembers.map(m => m.uid).sort(),
    ['u-no-tt', 'u-stale']
  );
});

test('computeGroupSmartAvailability reports Outside scheduled hours on Sunday and break periods', () => {
  const nowMs = SUNDAY_AFTERNOON.getTime();
  const records: MemberAvailabilityRecord[] = [
    {
      uid: 'u-free',
      fallbackRole: 'student',
      user: makeUser({ id: 'u-free', status: 'free' }),
      timetable: { uid: 'u-free', role: 'student', classes: [] },
      presence: { uid: 'u-free', role: 'student', active: true, lastActiveAt: nowMs, updatedAt: '' },
      userLoaded: true,
      timetableLoaded: true,
      presenceLoaded: true,
      userError: null,
      timetableError: null
    }
  ];

  const sundayResult = computeGroupSmartAvailability(records, ['u-free'], SUNDAY_AFTERNOON);
  assert.equal(sundayResult.isWithinScheduledHours, false);
  assert.equal(sundayResult.statusHeadline, 'Outside scheduled hours');
  assert.equal(sundayResult.freeCount, 0);

  const lunchResult = computeGroupSmartAvailability(records, ['u-free'], MONDAY_LUNCH);
  assert.equal(lunchResult.isWithinScheduledHours, false);
  assert.equal(lunchResult.statusHeadline, 'Outside scheduled hours');
  assert.equal(lunchResult.freeCount, 0);
});
