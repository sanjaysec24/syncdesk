import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDisplayNameInitials,
  isPlaceholderDisplayName,
  isValidFullNameInput,
  isValidSnapshotDisplayName,
  looksEmailDerivedName,
  looksLikeEmailAddress,
  matchesUserDisplayNameQuery,
  needsFullNameCorrection,
  resolveNameByUid,
  resolveUserDisplayName
} from './userDisplayName.ts';

test('looksLikeEmailAddress and looksEmailDerivedName identify email strings and email prefixes', () => {
  assert.equal(looksLikeEmailAddress('sanjaykumarbjc@gmail.com'), true);
  assert.equal(looksLikeEmailAddress('Sanjay Kumar'), false);
  assert.equal(looksEmailDerivedName('sanjaykumarbjc', 'sanjaykumarbjc@gmail.com'), true);
  assert.equal(looksEmailDerivedName('SANJAYKUMARBJC', 'sanjaykumarbjc@gmail.com'), true);
  assert.equal(looksEmailDerivedName('sanjaykumarbjc@gmail.com', 'sanjaykumarbjc@gmail.com'), true);
  assert.equal(looksEmailDerivedName('Sanjay Kumar', 'sanjaykumarbjc@gmail.com'), false);
});

test('resolveUserDisplayName always prefers explicit fullName and never falls back to email username', () => {
  // Explicit fullName overrides stale/email-derived name
  assert.equal(
    resolveUserDisplayName({
      fullName: 'Sanjay Kumar B',
      name: 'sanjaykumarbjc',
      email: 'sanjaykumarbjc@gmail.com'
    }),
    'Sanjay Kumar B'
  );

  // Legacy profile with genuine human name (no fullName yet) preserves genuine name
  assert.equal(
    resolveUserDisplayName({
      name: 'Dr. Priya Sharma',
      email: 'priya.sharma@sec.edu'
    }),
    'Dr. Priya Sharma'
  );

  // Legacy profile whose `name` was derived from email username falls back to 'User'
  assert.equal(
    resolveUserDisplayName({
      name: 'sanjaykumarbjc',
      email: 'sanjaykumarbjc@gmail.com'
    }),
    'User'
  );

  // Raw email stored in `name` falls back to 'User'
  assert.equal(
    resolveUserDisplayName({
      name: 'sanjaykumarbjc@gmail.com',
      email: 'sanjaykumarbjc@gmail.com'
    }),
    'User'
  );

  // Forbidden placeholders like Anonymous or Unnamed User fall back to 'User'
  assert.equal(resolveUserDisplayName({ name: 'Anonymous', email: 'a@sec.edu' }), 'User');
  assert.equal(resolveUserDisplayName({ name: 'Unnamed User', email: 'a@sec.edu' }), 'User');
  assert.equal(resolveUserDisplayName({ name: 'Campus Member', email: 'a@sec.edu' }), 'User');
  assert.equal(resolveUserDisplayName(null), 'User');
});

test('resolveNameByUid resolves live fullName from UID profile over stale snapshot names', () => {
  const usersMap = new Map([
    [
      'uid-1',
      {
        id: 'uid-1',
        fullName: 'Sanjay Kumar B',
        name: 'sanjaykumarbjc',
        email: 'sanjaykumarbjc@gmail.com'
      }
    ],
    [
      'uid-2',
      {
        id: 'uid-2',
        name: 'anandraj',
        email: 'anandraj@gmail.com'
      }
    ]
  ]);

  // Resolves actual fullName even when stored snapshot had email prefix
  assert.equal(resolveNameByUid('uid-1', usersMap, 'sanjaykumarbjc'), 'Sanjay Kumar B');

  // When profile exists without fullName and with email-derived name, resolves to 'User' even if stale snapshot exists
  assert.equal(resolveNameByUid('uid-2', usersMap, 'anandraj'), 'User');

  // Unknown UID rejects placeholder / email snapshots
  assert.equal(resolveNameByUid('uid-missing', usersMap, 'Anonymous'), 'User');
  assert.equal(resolveNameByUid('uid-missing', usersMap, 'foo@bar.com'), 'User');

  // Unknown UID preserves genuine snapshot name if not email/placeholder
  assert.equal(resolveNameByUid('uid-missing', usersMap, 'Karthik Subramanian'), 'Karthik Subramanian');
});

test('needsFullNameCorrection detects legacy email-derived profiles without touching valid ones', () => {
  assert.equal(
    needsFullNameCorrection({ name: 'sanjaykumarbjc', email: 'sanjaykumarbjc@gmail.com' }),
    true
  );
  assert.equal(
    needsFullNameCorrection({
      fullName: 'Sanjay Kumar B',
      name: 'sanjaykumarbjc',
      email: 'sanjaykumarbjc@gmail.com'
    }),
    false
  );
  assert.equal(
    needsFullNameCorrection({ name: 'Dr. Meenakshi Sundaram', email: 'meenakshi@sec.edu' }),
    false
  );
});

test('validation, snapshot, search, and initials helpers behave accurately', () => {
  assert.equal(isPlaceholderDisplayName('Anonymous'), true);
  assert.equal(isPlaceholderDisplayName('Meera Nair'), false);

  assert.equal(isValidFullNameInput('Sanjay Kumar'), true);
  assert.equal(isValidFullNameInput('sanjay@gmail.com'), false);
  assert.equal(isValidFullNameInput('Anonymous'), false);

  assert.equal(isValidSnapshotDisplayName('Campus Member'), false);
  assert.equal(isValidSnapshotDisplayName('Rohan Verma'), true);

  assert.equal(getDisplayNameInitials('Sanjay Kumar B'), 'SB');
  assert.equal(getDisplayNameInitials('User'), 'U');
  assert.equal(getDisplayNameInitials('sanjay@gmail.com'), 'U');

  assert.equal(
    matchesUserDisplayNameQuery(
      { fullName: 'Sanjay Kumar B', name: 'sanjaykumarbjc', email: 'sanjaykumarbjc@gmail.com' },
      'sanjay kumar'
    ),
    true
  );
  // Must not match email-derived `name` when fullName is missing
  assert.equal(
    matchesUserDisplayNameQuery(
      { name: 'sanjaykumarbjc', email: 'sanjaykumarbjc@gmail.com' },
      'sanjaykumarbjc'
    ),
    false
  );
});
