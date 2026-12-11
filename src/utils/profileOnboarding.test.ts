import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractGithubUsername,
  isValidGithubUsername,
  buildGithubProfileUrl,
  isValidPhoneNumber,
  isValidLinkedinProfileUrl,
  addProfileTag,
  removeProfileTag,
  resolveWhatsappValue,
  buildProfileCompletionPayload,
  buildProfileDraftPayload
} from './profileOnboarding.ts';

describe('profileOnboarding helpers', () => {
  it('extracts and builds GitHub profile URL from username or URL', () => {
    assert.equal(extractGithubUsername('sanjay-dev'), 'sanjay-dev');
    assert.equal(extractGithubUsername('@sanjay-dev'), 'sanjay-dev');
    assert.equal(extractGithubUsername('https://github.com/octocat/'), 'octocat');
    assert.equal(extractGithubUsername('github.com/sec-lab'), 'sec-lab');
    assert.equal(buildGithubProfileUrl('@sanjay-dev'), 'https://github.com/sanjay-dev');
    assert.equal(buildGithubProfileUrl('   '), undefined);
    assert.equal(isValidGithubUsername('valid-user-99'), true);
    assert.equal(isValidGithubUsername('-invalid'), false);
    assert.equal(isValidGithubUsername('bad user'), false);
  });

  it('validates phone numbers and LinkedIn URLs', () => {
    assert.equal(isValidPhoneNumber(''), true);
    assert.equal(isValidPhoneNumber('+91 98765 43210'), true);
    assert.equal(isValidPhoneNumber('123'), false);

    assert.equal(isValidLinkedinProfileUrl(''), true);
    assert.equal(isValidLinkedinProfileUrl('https://www.linkedin.com/in/sanjay'), true);
    assert.equal(isValidLinkedinProfileUrl('http://linkedin.com/in/faculty-1'), true);
    assert.equal(isValidLinkedinProfileUrl('https://example.com/in/sanjay'), false);
    assert.equal(isValidLinkedinProfileUrl('not-a-url'), false);
  });

  it('adds and removes tags with case-insensitive deduplication and max limit', () => {
    const start = ['React', 'Python'];
    const afterAdd = addProfileTag(start, 'react, TypeScript, Embedded C, typescript');
    assert.deepEqual(afterAdd, ['React', 'Python', 'TypeScript', 'Embedded C']);

    const afterRemove = removeProfileTag(afterAdd, 1);
    assert.deepEqual(afterRemove, ['React', 'TypeScript', 'Embedded C']);

    const capped = addProfileTag(
      Array.from({ length: 24 }, (_, i) => `Skill-${i}`),
      'Extra-1, Extra-2'
    );
    assert.equal(capped.length, 25);
    assert.equal(capped[24], 'Extra-1');
  });

  it('resolves WhatsApp number cleanly based on Same as phone checkbox', () => {
    assert.equal(resolveWhatsappValue('1111111111', '9876543210', true), '9876543210');
    assert.equal(resolveWhatsappValue('9123456789', '9876543210', false), '9123456789');
  });

  it('builds Student payload without duplicate signup fields or empty overwrites', () => {
    const payload = buildProfileCompletionPayload({
      role: 'student',
      phone: '9876543210',
      whatsappNumber: '',
      sameAsPhone: true,
      linkedinUrl: '',
      githubUsername: 'sanjay01',
      bio: 'CS undergrad focused on IoT.',
      skills: ['React', 'C++'],
      interests: ['Robotics'],
      areasOfExpertise: ['Should not leak to student'],
      emailVerified: true
    });

    assert.equal(payload.profileCompleted, true);
    assert.equal(payload.emailVerified, true);
    assert.equal(payload.phone, '9876543210');
    assert.equal(payload.whatsappNumber, '9876543210');
    assert.equal(payload.githubUrl, 'https://github.com/sanjay01');
    assert.equal('linkedinUrl' in payload, false);
    assert.equal('areasOfExpertise' in payload, false);
    assert.equal('name' in payload, false);
    assert.equal('regNumber' in payload, false);
    assert.equal('department' in payload, false);
    assert.equal('year' in payload, false);
    assert.equal('email' in payload, false);
    assert.deepEqual(payload.skills, ['React', 'C++']);
    assert.deepEqual(payload.interests, ['Robotics']);
  });

  it('builds Faculty payload with Areas of Expertise, Research Interests, and onboarding step', () => {
    const payload = buildProfileCompletionPayload({
      role: 'faculty',
      phone: '+91 90000 11111',
      whatsappNumber: '+91 90000 22222',
      sameAsPhone: false,
      linkedinUrl: 'https://www.linkedin.com/in/prof-anand',
      githubUsername: '',
      bio: 'Associate Professor in AI & ML.',
      skills: ['Should not leak to faculty'],
      interests: ['Explainable AI', 'Edge Computing'],
      areasOfExpertise: ['Deep Learning', 'NLP'],
      emailVerified: true,
      existingUser: { onboardingCompleted: false, timetableCompleted: false }
    });

    assert.equal(payload.profileCompleted, true);
    assert.equal(payload.currentOnboardingStep, 'TIMETABLE');
    assert.equal(payload.whatsappNumber, '+91 90000 22222');
    assert.equal(payload.linkedinUrl, 'https://www.linkedin.com/in/prof-anand');
    assert.equal('githubUrl' in payload, false);
    assert.equal('skills' in payload, false);
    assert.equal('employeeId' in payload, false);
    assert.deepEqual(payload.areasOfExpertise, ['Deep Learning', 'NLP']);
    assert.deepEqual(payload.interests, ['Explainable AI', 'Edge Computing']);
  });

  it('persists partial draft fields cleanly without marking profileCompleted true or sending empty/invalid fields', () => {
    const emptyDraft = buildProfileDraftPayload({
      role: 'student',
      phone: '12', // invalid short phone should be ignored
      whatsappNumber: '',
      sameAsPhone: false,
      linkedinUrl: 'not-a-url',
      githubUsername: '',
      bio: '   ',
      skills: [],
      interests: [],
      areasOfExpertise: []
    });
    assert.deepEqual(emptyDraft, {});

    const partialStudentDraft = buildProfileDraftPayload({
      role: 'student',
      phone: '+91 98765 43210',
      whatsappNumber: '',
      sameAsPhone: false,
      linkedinUrl: '',
      githubUsername: '',
      bio: 'Partial student bio saved before exit.',
      skills: ['Embedded C'],
      interests: [],
      areasOfExpertise: [],
      existingUser: { profileCompleted: false }
    });

    assert.equal(partialStudentDraft.profileCompleted, false);
    assert.equal(partialStudentDraft.onboardingStep, 'profile_completion');
    assert.equal(partialStudentDraft.phone, '+91 98765 43210');
    assert.equal(partialStudentDraft.bio, 'Partial student bio saved before exit.');
    assert.deepEqual(partialStudentDraft.skills, ['Embedded C']);
    assert.equal('whatsappNumber' in partialStudentDraft, false);
    assert.equal('linkedinUrl' in partialStudentDraft, false);
    assert.equal('githubUrl' in partialStudentDraft, false);

    const partialFacultyDraft = buildProfileDraftPayload({
      role: 'faculty',
      phone: '',
      whatsappNumber: '',
      sameAsPhone: false,
      linkedinUrl: 'https://www.linkedin.com/in/prof-anand',
      githubUsername: '',
      bio: '',
      skills: [],
      interests: ['Edge AI'],
      areasOfExpertise: ['VLSI'],
      existingUser: { profileCompleted: false }
    });
    assert.equal(partialFacultyDraft.profileCompleted, false);
    assert.equal(partialFacultyDraft.currentOnboardingStep, 'PROFILE_COMPLETE');
    assert.deepEqual(partialFacultyDraft.areasOfExpertise, ['VLSI']);
  });
});
