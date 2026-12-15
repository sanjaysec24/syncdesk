import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert';
import { buildFirestoreErrorInfo, formatFirestoreErrorMessage, OperationType } from './firestoreError';
import { isGroupMember } from './groupGovernance';

test('firestoreError formatting translates permission-denied errors correctly', () => {
  const err = { code: 'permission-denied', message: 'Missing or insufficient permissions.' };
  const formatted = formatFirestoreErrorMessage(err);
  assert.ok(formatted.includes('Missing or insufficient permissions'), 'Should detect permission denied');
  assert.ok(formatted.includes('sec-idealab'), 'Should reference target Firebase project');
});

test('firestoreError formatting translates index errors correctly', () => {
  const err = { code: 'failed-precondition', message: 'The query requires an index.' };
  const formatted = formatFirestoreErrorMessage(err);
  assert.ok(formatted.includes('index'), 'Should detect index requirement');
});

test('buildFirestoreErrorInfo captures operation type and path metadata', () => {
  const err = new Error('Test error');
  const info = buildFirestoreErrorInfo(err, OperationType.CREATE, 'groups/group123/projects');
  assert.strictEqual(info.operationType, OperationType.CREATE);
  assert.strictEqual(info.path, 'groups/group123/projects');
  assert.strictEqual(info.error, 'Test error');
});

test('firestore.rules avoids unsafe unguarded request.auth.token custom-claim dot access and enforces strict group message rules', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesText = fs.readFileSync(rulesPath, 'utf8');

  // Ensure custom claims use safe .get(...) instead of unguarded dot notation
  assert.strictEqual(
    /request\.auth\.token\.(admin|role|adminTier|superAdmin|super_admin)\b/.test(rulesText),
    false,
    'Custom claims on request.auth.token must use .get() to avoid undefined-property evaluation errors'
  );

  // Ensure group subcollections enforce strict membership without empty-array wildcard bypass
  assert.strictEqual(
    rulesText.includes('members.size() == 0'),
    false,
    'isGroupMemberData must not grant membership to arbitrary users when members is empty'
  );
  assert.ok(
    rulesText.includes('match /messages/{messageId}'),
    'Group Team Discussion subcollection rule must be defined'
  );
  assert.strictEqual(
    /allow read,\s*write:\s*if\s*true\b/.test(rulesText),
    false,
    'firestore.rules must never allow unguarded read/write'
  );
});

test('isGroupMember identifies leader and explicit members strictly', () => {
  const group = {
    id: 'g1',
    leaderId: 'uid-leader',
    createdBy: 'uid-leader',
    members: ['uid-leader', 'uid-m2', 'uid-m3']
  };
  assert.strictEqual(isGroupMember(group, 'uid-leader'), true);
  assert.strictEqual(isGroupMember(group, 'uid-m2'), true);
  assert.strictEqual(isGroupMember(group, 'uid-outsider'), false);
});

test('firestore.rules /groups allow list aligns directly with client query constraints while preserving isolation', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  const groupServicePath = path.resolve(process.cwd(), 'src/services/groupService.ts');
  const groupServiceText = fs.readFileSync(groupServicePath, 'utf8');

  const listMatch = rulesText.match(/match \/groups\/\{groupId\}[\s\S]*?(allow list:[\s\S]*?\n\s*\);\n)/);
  assert.ok(listMatch, 'match /groups/{groupId} allow list rule must exist');
  const allowListBlock = listMatch[1];

  // Must not use resource.data.get(...) in allow list (fails Firestore static query validation)
  assert.strictEqual(
    /resource\.data\.get\(/.test(allowListBlock),
    false,
    'groups allow list must not call resource.data.get(...) because Firestore cannot prove it against .where() clauses'
  );

  // Must not require extra resource.data.members is list inside allow list (array-contains proves in)
  assert.strictEqual(
    allowListBlock.includes('resource.data.members is list'),
    false,
    'groups allow list should match request.auth.uid in resource.data.members directly for array-contains queries'
  );

  // Must check direct approved + desk + active fields aligned with subscribeToDeskGroups discoverable query
  assert.ok(allowListBlock.includes("resource.data.visibility == 'desk'"));
  assert.ok(allowListBlock.includes("resource.data.groupStatus == 'approved'"));
  assert.ok(allowListBlock.includes("resource.data.status == 'active'"));
  assert.ok(allowListBlock.includes('isActiveDeskMemberForList(resource.data.deskId, request.auth.uid)'));

  // Verify client discoverable query mirrors those exact constraints
  assert.ok(groupServiceText.includes("where('deskId', '==', deskId)"));
  assert.ok(groupServiceText.includes("where('visibility', '==', 'desk')"));
  assert.ok(groupServiceText.includes("where('groupStatus', '==', 'approved')"));
  assert.ok(groupServiceText.includes("where('status', '==', 'active')"));

  // Preserve Team Discussion subcollection rule intact
  assert.ok(rulesText.includes('match /messages/{messageId}'));
});

