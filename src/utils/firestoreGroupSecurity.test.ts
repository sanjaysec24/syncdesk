import test from 'node:test';
import assert from 'node:assert';
import { buildFirestoreErrorInfo, formatFirestoreErrorMessage, OperationType } from './firestoreError';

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
