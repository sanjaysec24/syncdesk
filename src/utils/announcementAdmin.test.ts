import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnnouncementCreatePayload,
  buildAnnouncementUpdatePayload,
  filterVisibleAnnouncementsForRole
} from './announcementAdmin';

test('draft announcement omits publishedAt and never passes undefined', () => {
  const draft = buildAnnouncementCreatePayload(
    {
      title: 'Draft Notice',
      description: 'Details for draft.',
      category: 'Academic',
      priority: 'normal',
      targetAudience: 'all',
      status: 'draft'
    },
    'ann-1',
    'Admin',
    'admin-uid',
    '2026-04-01T10:00:00.000Z'
  );

  assert.equal('publishedAt' in draft, false);
  assert.equal(draft.status, 'draft');
});

test('published announcement sets publishedAt and update payload strips undefined', () => {
  const pub = buildAnnouncementCreatePayload(
    {
      title: 'Live Notice',
      description: 'Visible to students.',
      category: 'Idea Lab',
      priority: 'urgent',
      targetAudience: 'students',
      status: 'published'
    },
    'ann-2',
    'Admin',
    'admin-uid',
    '2026-04-01T10:00:00.000Z'
  );

  assert.equal(pub.publishedAt, '2026-04-01T10:00:00.000Z');

  const upd = buildAnnouncementUpdatePayload(
    { status: 'archived', title: undefined },
    '2026-04-02T10:00:00.000Z'
  );
  assert.equal('title' in upd, false);
  assert.equal(upd.status, 'archived');
});

test('filterVisibleAnnouncementsForRole filters audience and prioritizes urgent announcements', () => {
  const items = [
    buildAnnouncementCreatePayload(
      {
        title: 'Faculty Only',
        description: 'Faculty memo.',
        category: 'Academic',
        priority: 'urgent',
        targetAudience: 'faculty',
        status: 'published'
      },
      '1',
      'Admin',
      'a1',
      '2026-04-01T08:00:00.000Z'
    ),
    buildAnnouncementCreatePayload(
      {
        title: 'All Users Normal',
        description: 'Campus update.',
        category: 'General',
        priority: 'normal',
        targetAudience: 'all',
        status: 'published'
      },
      '2',
      'Admin',
      'a1',
      '2026-04-01T09:00:00.000Z'
    ),
    buildAnnouncementCreatePayload(
      {
        title: 'Students Urgent',
        description: 'Hackathon deadline.',
        category: 'Urgent',
        priority: 'urgent',
        targetAudience: 'students',
        status: 'published'
      },
      '3',
      'Admin',
      'a1',
      '2026-04-01T07:00:00.000Z'
    ),
    buildAnnouncementCreatePayload(
      {
        title: 'Hidden Draft',
        description: 'Not live yet.',
        category: 'General',
        priority: 'urgent',
        targetAudience: 'all',
        status: 'draft'
      },
      '4',
      'Admin',
      'a1',
      '2026-04-01T10:00:00.000Z'
    )
  ];

  const studentVisible = filterVisibleAnnouncementsForRole(items, 'student');
  assert.deepEqual(studentVisible.map(i => i.id), ['3', '2']);

  const facultyVisible = filterVisibleAnnouncementsForRole(items, 'faculty');
  assert.deepEqual(facultyVisible.map(i => i.id), ['1', '2']);
});
