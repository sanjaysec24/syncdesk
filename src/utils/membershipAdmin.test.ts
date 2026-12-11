import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertNoUndefinedDeep,
  buildMembershipApprovalWrites,
  buildMembershipRejectionWrites,
  formatMembershipTimestamp,
  stripUndefinedDeep,
  toTimestampMillis
} from './membershipAdmin';

class MockFieldValue {
  _methodName = 'serverTimestamp';
}
const SENTINEL = new MockFieldValue();

test('buildMembershipRejectionWrites never includes joinedAt or undefined values', () => {
  const { memberDoc, userUpdate, deskUpdate } = buildMembershipRejectionWrites(
    {
      deskId: 'desk-tech-society',
      uid: 'user-123',
      role: 'student',
      adminUid: 'admin-1',
      adminName: 'Dr. Admin',
      rejectionReason: 'Lab capacity reached for this semester.',
      nowIso: '2026-04-01T10:00:00.000Z',
      serverTimestampSentinel: SENTINEL
    },
    {
      memberDocExists: false,
      userData: {
        pendingDeskRequestIds: ['desk-tech-society', 'desk-other'],
        rejectedDeskRequestIds: [],
        joinedDeskIds: ['desk-tech-society'],
        pendingMembershipRequests: {
          'desk-tech-society': {
            requestId: 'req_1',
            deskId: 'desk-tech-society',
            uid: 'user-123',
            status: 'pending',
            requestedAt: '2026-03-31T08:00:00.000Z'
          }
        }
      },
      deskData: {
        pendingRequests: ['user-123', 'user-456'],
        members: ['user-123', 'user-789']
      }
    }
  );

  assert.equal('joinedAt' in memberDoc, false);
  assert.equal(memberDoc.status, 'rejected');
  assert.equal(memberDoc.rejectedAt, SENTINEL);
  assert.equal(memberDoc.reviewedAt, SENTINEL);
  assert.equal(memberDoc.rejectedBy, 'admin-1');
  assert.equal(memberDoc.rejectionReason, 'Lab capacity reached for this semester.');

  assert.deepEqual(userUpdate.pendingDeskRequestIds, ['desk-other']);
  assert.deepEqual(userUpdate.rejectedDeskRequestIds, ['desk-tech-society']);
  assert.deepEqual(userUpdate.joinedDeskIds, []);
  assert.equal(userUpdate.pendingMembershipRequests['desk-tech-society'].status, 'rejected');
  assert.equal(
    userUpdate.pendingMembershipRequests['desk-tech-society'].rejectionReason,
    'Lab capacity reached for this semester.'
  );

  assert.deepEqual(deskUpdate.pendingRequests, ['user-456']);
  assert.deepEqual(deskUpdate.members, ['user-789']);
  assert.doesNotThrow(() => assertNoUndefinedDeep({ memberDoc, userUpdate, deskUpdate }));
});

test('buildMembershipRejectionWrites omits rejectionReason when empty', () => {
  const { memberDoc, userUpdate } = buildMembershipRejectionWrites(
    {
      deskId: 'desk-1',
      uid: 'u-1',
      role: 'faculty',
      adminUid: 'admin-1',
      adminName: 'Admin',
      rejectionReason: '   ',
      nowIso: '2026-04-01T10:00:00.000Z',
      serverTimestampSentinel: SENTINEL
    },
    { memberDocExists: false, userData: {}, deskData: {} }
  );

  assert.equal('joinedAt' in memberDoc, false);
  assert.equal('rejectionReason' in memberDoc, false);
  assert.equal('rejectionReason' in userUpdate.pendingMembershipRequests['desk-1'], false);
});

test('buildMembershipApprovalWrites assigns joinedAt/approvedAt and clears rejected status', () => {
  const { memberDoc, userUpdate, deskUpdate } = buildMembershipApprovalWrites(
    {
      deskId: 'desk-1',
      uid: 'u-2',
      role: 'faculty',
      adminUid: 'admin-1',
      adminName: 'Admin User',
      nowIso: '2026-04-01T10:00:00.000Z',
      serverTimestampSentinel: SENTINEL
    },
    {
      memberDocExists: false,
      userData: {
        pendingDeskRequestIds: ['desk-1'],
        rejectedDeskRequestIds: ['desk-1'],
        joinedDeskIds: []
      },
      deskData: {
        pendingRequests: ['u-2'],
        members: []
      }
    }
  );

  assert.equal(memberDoc.status, 'active');
  assert.equal(memberDoc.approvalStatus, 'approved');
  assert.equal(memberDoc.joinedAt, SENTINEL);
  assert.equal(memberDoc.approvedAt, SENTINEL);
  assert.equal(memberDoc.approvedBy, 'admin-1');

  assert.equal(userUpdate.deskJoined, true);
  assert.deepEqual(userUpdate.joinedDeskIds, ['desk-1']);
  assert.deepEqual(userUpdate.pendingDeskRequestIds, []);
  assert.deepEqual(userUpdate.rejectedDeskRequestIds, []);
  assert.equal(userUpdate.pendingMembershipRequests['desk-1'].status, 'approved');

  assert.deepEqual(deskUpdate.pendingRequests, []);
  assert.deepEqual(deskUpdate.members, ['u-2']);
});

test('duplicate resolution guards throw descriptive errors', () => {
  assert.throws(
    () =>
      buildMembershipApprovalWrites(
        {
          deskId: 'desk-1',
          uid: 'u-1',
          role: 'student',
          adminUid: 'admin-1',
          adminName: 'Admin',
          nowIso: '2026-04-01T10:00:00.000Z',
          serverTimestampSentinel: SENTINEL
        },
        { memberDocExists: true, memberStatus: 'active' }
      ),
    /already been approved/
  );

  assert.throws(
    () =>
      buildMembershipRejectionWrites(
        {
          deskId: 'desk-1',
          uid: 'u-1',
          role: 'student',
          adminUid: 'admin-1',
          adminName: 'Admin',
          nowIso: '2026-04-01T10:00:00.000Z',
          serverTimestampSentinel: SENTINEL
        },
        { memberDocExists: true, memberStatus: 'rejected' }
      ),
    /already been rejected/
  );
});

test('stripUndefinedDeep preserves sentinel objects and timestamps convert cleanly', () => {
  const cleaned = stripUndefinedDeep({
    a: 1,
    b: undefined,
    nested: { x: 'ok', y: undefined },
    sentinel: SENTINEL
  });
  assert.deepEqual(cleaned, { a: 1, nested: { x: 'ok' }, sentinel: SENTINEL });

  const ts = { toMillis: () => 1711965600000 };
  assert.equal(toTimestampMillis(ts), 1711965600000);
  assert.notEqual(formatMembershipTimestamp(ts), '—');
});
