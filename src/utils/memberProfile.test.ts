import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMemberDisplayTimetable,
  buildMemberProfilePath,
  canViewerShowDirectoryPhone,
  extractMemberGithubProfile,
  extractMemberLinkedinProfile,
  resolveMemberProfileBackPath,
  sanitizePublicMemberProfile
} from './memberProfile';
import { User } from '../types';

const makeMember = (overrides: Partial<User> = {}): User => ({
  id: 'user-123',
  name: 'Aarav Sharma',
  email: 'aarav@sec.edu',
  role: 'student',
  department: 'Computer Science & Engineering',
  year: '3rd Year',
  regNumber: '212222040001',
  avatar: 'https://res.cloudinary.com/demo/image/upload/v1/avatar.jpg',
  coverPhoto: 'https://res.cloudinary.com/demo/image/upload/v1/cover.jpg',
  status: 'free',
  currentLocation: 'AICTE Idea Lab',
  bio: 'Building embedded systems and distributed apps.',
  phone: '+91 98765 43210',
  whatsappNumber: '+91 98765 43210',
  linkedinUrl: 'https://www.linkedin.com/in/aarav-sharma',
  githubUrl: 'https://github.com/aarav-dev',
  skills: ['TypeScript', 'React', 'ESP32'],
  interests: ['Robotics', 'Systems'],
  timetableSubmitted: true,
  profileCompleted: true,
  emailVerified: true,
  ...overrides
});

test('buildMemberProfilePath generates clean Desk, Group, and global member profile URLs', () => {
  assert.equal(buildMemberProfilePath('uid-1'), '/members/uid-1');
  assert.equal(
    buildMemberProfilePath('uid-1', { deskId: 'desk-ai' }),
    '/desks/desk-ai/members/uid-1'
  );
  assert.equal(
    buildMemberProfilePath('uid-1', { deskId: 'desk-ai', groupId: 'grp-9' }),
    '/desks/desk-ai/groups/grp-9/members/uid-1'
  );
  assert.equal(
    buildMemberProfilePath('uid-1', { deskId: 'desk-ai', from: '/desk/desk-ai' }),
    '/desks/desk-ai/members/uid-1?from=%2Fdesk%2Fdesk-ai'
  );
  // Unsafe external redirect paths must be stripped
  assert.equal(
    buildMemberProfilePath('uid-1', { from: 'https://evil.example/phish' }),
    '/members/uid-1'
  );
});

test('resolveMemberProfileBackPath preserves originating Desk, Group, and safe return paths', () => {
  assert.equal(
    resolveMemberProfileBackPath({
      deskId: 'desk-ai',
      groupId: 'grp-9',
      from: '/desks/desk-ai/groups/grp-9'
    }),
    '/desks/desk-ai/groups/grp-9'
  );
  assert.equal(
    resolveMemberProfileBackPath({ deskId: 'desk-ai', groupId: 'grp-9' }),
    '/desks/desk-ai/groups/grp-9'
  );
  assert.equal(resolveMemberProfileBackPath({ deskId: 'desk-ai' }), '/desks/desk-ai/members');
  assert.equal(resolveMemberProfileBackPath({ isAdmin: true }), '/admin/users');
  assert.equal(resolveMemberProfileBackPath({}), '/members');
});

test('sanitizePublicMemberProfile hides private fields, rejects unsafe links, and never sets canEditProfile for peers', () => {
  const target = makeMember({
    linkedinUrl: 'javascript:alert(1)',
    githubUrl: 'https://github.com/octocat',
    privacySettings: {
      showEmail: false,
      showPhone: false,
      showWhatsapp: true,
      publicProfileEnabled: true
    }
  });

  const peerView = sanitizePublicMemberProfile(target, { uid: 'viewer-999', isAdmin: false });
  assert.equal(peerView.status, 'allowed');
  assert.equal(peerView.isOwner, false);
  assert.equal(peerView.canEditProfile, false);
  assert.equal(peerView.editProfilePath, null);
  assert.equal(peerView.email, null);
  assert.equal(peerView.phone, null);
  assert.equal(peerView.telHref, null);
  assert.equal(peerView.whatsappHref, 'https://wa.me/919876543210');
  assert.equal(peerView.linkedinUrl, null);
  assert.deepEqual(peerView.github, {
    username: 'octocat',
    url: 'https://github.com/octocat'
  });

  // Owner sees their own details and gets Edit Profile route
  const ownerView = sanitizePublicMemberProfile(target, { uid: 'user-123', isAdmin: false });
  assert.equal(ownerView.status, 'allowed');
  assert.equal(ownerView.isOwner, true);
  assert.equal(ownerView.canEditProfile, true);
  assert.equal(ownerView.editProfilePath, '/student/profile');
  assert.equal(ownerView.email, 'aarav@sec.edu');
  assert.equal(ownerView.telHref, 'tel:+919876543210');
});

test('sanitizePublicMemberProfile enforces private profile, admin restriction, and deactivated checks', () => {
  const privateMember = makeMember({
    privacySettings: {
      showEmail: true,
      showPhone: true,
      showWhatsapp: true,
      publicProfileEnabled: false
    }
  });

  const blocked = sanitizePublicMemberProfile(privateMember, { uid: 'other-1', isAdmin: false });
  assert.equal(blocked.status, 'private');
  assert.equal(blocked.email, null);

  const adminBypass = sanitizePublicMemberProfile(privateMember, { uid: 'admin-1', isAdmin: true });
  assert.equal(adminBypass.status, 'allowed');
  assert.equal(adminBypass.canEditProfile, false);

  const deactivated = makeMember({ accountStatus: 'deactivated' });
  assert.equal(
    sanitizePublicMemberProfile(deactivated, { uid: 'other-1', isAdmin: false }).status,
    'unavailable'
  );

  const adminTarget = makeMember({ role: 'admin', id: 'adm-1' });
  assert.equal(
    sanitizePublicMemberProfile(adminTarget, { uid: 'other-1', isAdmin: false }).status,
    'restricted'
  );
});

test('sanitizePublicMemberProfile hides empty sections instead of inventing fake fields', () => {
  const sparse = makeMember({
    bio: '   ',
    phone: '0000000000',
    whatsappNumber: '',
    linkedinUrl: '',
    githubUrl: '',
    currentLocation: '',
    skills: [],
    interests: [],
    privacySettings: {
      showEmail: false,
      showPhone: false,
      showWhatsapp: false,
      publicProfileEnabled: true
    }
  });

  const result = sanitizePublicMemberProfile(sparse, { uid: 'viewer-2', isAdmin: false });
  assert.equal(result.hasAboutSection, false);
  assert.equal(result.hasSocialSection, false);
  assert.equal(result.hasContactSection, false);
  assert.equal(result.hasSkillsInterestsTags, false);
  assert.equal(result.currentLocation, null);
});

test('social extractors and directory phone guard handle edge cases accurately', () => {
  assert.equal(extractMemberLinkedinProfile('https://linkedin.com/in/faculty-sec'), 'https://linkedin.com/in/faculty-sec');
  assert.equal(extractMemberLinkedinProfile('https://example.com/in/fake'), null);
  assert.deepEqual(extractMemberGithubProfile('@sec_lab'), null); // underscore invalid in GH username
  assert.deepEqual(extractMemberGithubProfile('https://github.com/SaveethaLab/'), {
    username: 'SaveethaLab',
    url: 'https://github.com/SaveethaLab'
  });

  assert.equal(
    canViewerShowDirectoryPhone({
      phone: '+91 9876543210',
      privacySettings: { showEmail: true, showPhone: false, showWhatsapp: false, publicProfileEnabled: true }
    }),
    false
  );
  assert.equal(
    canViewerShowDirectoryPhone({
      phone: '+91 9876543210',
      privacySettings: { showEmail: true, showPhone: true, showWhatsapp: false, publicProfileEnabled: true }
    }),
    true
  );
});

test('buildMemberDisplayTimetable builds weekly schedule for faculty classes and returns null when unsubmitted', () => {
  assert.equal(buildMemberDisplayTimetable(null, makeMember({ timetableSubmitted: false })), null);

  const facultySchedule = buildMemberDisplayTimetable(
    {
      weeklyOffDays: ['Saturday'],
      facultyClasses: [
        {
          id: 'fc-1',
          subCode: 'CS301',
          subName: 'Operating Systems',
          day: 'Monday',
          periodId: 'P1',
          startTime: '08:00 AM',
          endTime: '09:30 AM',
          slotTag: 'Lecture',
          studentStrength: 60,
          createdAt: '',
          updatedAt: ''
        }
      ]
    },
    makeMember({ role: 'faculty', timetableSubmitted: true })
  );

  assert.ok(facultySchedule);
  assert.equal(facultySchedule?.Monday?.[0]?.title, 'Operating Systems');
  assert.equal(facultySchedule?.Monday?.[0]?.code, 'CS301');
  assert.equal(facultySchedule?.Monday?.[1]?.type, 'free');
  assert.equal(facultySchedule?.Saturday?.[0]?.title, 'Weekly Off');
});
