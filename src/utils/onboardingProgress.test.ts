import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../types/index.ts';
import {
  getRouteForOnboardingStep,
  hasCompletedRequiredProfile,
  reconcileUserOnboardingState,
  resolveOnboardingStep
} from './onboardingProgress.ts';
import { isSafePreviousPathForSession } from '../config/navigation.ts';

const baseStudent: User = {
  id: 'stu-1',
  name: 'Sanjay Kumar',
  email: 'sanjay@sec.edu',
  role: 'student',
  department: 'Computer Science & Engineering (CSE)',
  year: 'III Year',
  regNumber: '212301045',
  avatar: '',
  status: 'free',
  emailVerified: false,
  profileCompleted: false,
  timetableSubmitted: false,
  timetableCompleted: false,
  onboardingCompleted: false
};

const baseFaculty: User = {
  id: 'fac-1',
  name: 'Dr. Anand',
  email: 'anand@sec.edu',
  role: 'faculty',
  department: 'Computer Science & Engineering',
  designation: 'Associate Professor',
  employeeId: 'FAC101',
  avatar: '',
  status: 'free',
  emailVerified: false,
  profileCompleted: false,
  timetableSubmitted: false,
  timetableCompleted: false,
  onboardingCompleted: false
};

describe('onboardingProgress resolution & persistence rules', () => {
  it('routes newly registered Student & Faculty to email verification', () => {
    const stuStep = resolveOnboardingStep(baseStudent, false, { studentTimetableRecord: null });
    assert.equal(stuStep, 'email_verification');
    assert.equal(getRouteForOnboardingStep('student', stuStep), '/verify-email');

    const facStep = resolveOnboardingStep(baseFaculty, false, { facultyTimetableRecord: null });
    assert.equal(facStep, 'email_verification');
    assert.equal(getRouteForOnboardingStep('faculty', facStep), '/verify-email');
  });

  it('routes verified user with incomplete profile to profile completion', () => {
    const stuRes = reconcileUserOnboardingState(baseStudent, true, { studentTimetableRecord: null });
    assert.equal(stuRes.step, 'profile_completion');
    assert.equal(stuRes.route, '/profile/complete');
    assert.equal(stuRes.reconcilePatch.emailVerified, true);
    assert.equal(stuRes.reconcilePatch.onboardingStep, 'profile_completion');

    const facRes = reconcileUserOnboardingState(baseFaculty, true, { facultyTimetableRecord: null });
    assert.equal(facRes.step, 'profile_completion');
    assert.equal(facRes.route, '/profile/complete');
    assert.equal(facRes.facultyStep, 'PROFILE_COMPLETE');
    assert.equal(facRes.reconcilePatch.emailVerified, true);
  });

  it('resumes profile completion when partial additional draft data is saved with profileCompleted false', () => {
    const partialStudent: User = {
      ...baseStudent,
      emailVerified: true,
      profileCompleted: false,
      phone: '+91 98765 43210',
      bio: 'Draft bio saved before sign out'
    };
    const stuRes = reconcileUserOnboardingState(partialStudent, true, { studentTimetableRecord: null });
    assert.equal(stuRes.step, 'profile_completion');
    assert.equal(stuRes.route, '/profile/complete');
    assert.equal(stuRes.user.phone, '+91 98765 43210');
    assert.equal(stuRes.user.bio, 'Draft bio saved before sign out');
    assert.equal(stuRes.user.regNumber, '212301045');

    const partialFaculty: User = {
      ...baseFaculty,
      emailVerified: true,
      profileCompleted: false,
      areasOfExpertise: ['Robotics']
    };
    const facRes = reconcileUserOnboardingState(partialFaculty, true, { facultyTimetableRecord: null });
    assert.equal(facRes.step, 'profile_completion');
    assert.equal(facRes.route, '/profile/complete');
    assert.deepEqual(facRes.user.areasOfExpertise, ['Robotics']);
    assert.equal(facRes.user.employeeId, 'FAC101');
  });

  it('routes profile-completed user without timetable directly to timetable setup (skips Complete Your Profile)', () => {
    const stuProfileDone: User = { ...baseStudent, emailVerified: true, profileCompleted: true };
    const stuRes = reconcileUserOnboardingState(stuProfileDone, true, { studentTimetableRecord: null });
    assert.equal(stuRes.step, 'timetable_setup');
    assert.equal(stuRes.route, '/student/timetable');
    assert.equal(stuRes.user.onboardingCompleted, false);

    const facProfileDone: User = { ...baseFaculty, emailVerified: true, profileCompleted: true };
    const facRes = reconcileUserOnboardingState(facProfileDone, true, { facultyTimetableRecord: null });
    assert.equal(facRes.step, 'timetable_setup');
    assert.equal(facRes.route, '/faculty/timetable');
    assert.equal(facRes.user.onboardingCompleted, false);
  });

  it('never marks DRAFT timetable as completed onboarding', () => {
    const stuDraft = reconcileUserOnboardingState(
      { ...baseStudent, emailVerified: true, profileCompleted: true },
      true,
      {
        studentTimetableRecord: {
          uid: 'stu-1',
          status: 'DRAFT',
          schedule: {
            Monday: [{ periodNumber: 1, timeRange: '08:00 AM – 09:30 AM', title: 'ML', type: 'lecture' }]
          }
        }
      }
    );
    assert.equal(stuDraft.step, 'timetable_setup');
    assert.equal(stuDraft.user.timetableCompleted, false);
    assert.equal(stuDraft.user.onboardingCompleted, false);
    assert.equal(stuDraft.route, '/student/timetable');

    const facDraft = reconcileUserOnboardingState(
      { ...baseFaculty, emailVerified: true, profileCompleted: true },
      true,
      {
        facultyTimetableRecord: {
          uid: 'fac-1',
          role: 'faculty',
          weeklyOffDays: [],
          facultyClasses: [],
          status: 'DRAFT',
          createdAt: '',
          updatedAt: ''
        }
      }
    );
    assert.equal(facDraft.step, 'timetable_setup');
    assert.equal(facDraft.user.timetableCompleted, false);
    assert.equal(facDraft.user.onboardingCompleted, false);
  });

  it('grants dashboard access after finalized timetable for Student, and after Desk stage for Faculty', () => {
    const stuFinal = reconcileUserOnboardingState(
      { ...baseStudent, emailVerified: true, profileCompleted: true },
      true,
      {
        studentTimetableRecord: {
          uid: 'stu-1',
          status: 'FINALIZED',
          schedule: {
            Monday: [{ periodNumber: 1, timeRange: '08:00 AM – 09:30 AM', title: 'ML', type: 'lecture' }]
          }
        }
      }
    );
    assert.equal(stuFinal.step, 'completed');
    assert.equal(stuFinal.route, '/student/dashboard');
    assert.equal(stuFinal.user.timetableCompleted, true);
    assert.equal(stuFinal.user.onboardingCompleted, true);

    const facFinalTimetable = reconcileUserOnboardingState(
      { ...baseFaculty, emailVerified: true, profileCompleted: true },
      true,
      {
        facultyTimetableRecord: {
          uid: 'fac-1',
          role: 'faculty',
          weeklyOffDays: [],
          facultyClasses: [
            {
              id: 'fc-1',
              subCode: 'CS101',
              subName: 'Algorithms',
              day: 'Monday',
              periodId: 'P1',
              startTime: '08:00 AM',
              endTime: '09:30 AM',
              slotTag: 'Section A',
              studentStrength: 60
            }
          ],
          status: 'FINALIZED',
          createdAt: '',
          updatedAt: ''
        }
      }
    );
    assert.equal(facFinalTimetable.step, 'desk_discovery');
    assert.equal(facFinalTimetable.route, '/faculty/desks');
    assert.equal(facFinalTimetable.user.onboardingCompleted, false);

    const facCompleted = reconcileUserOnboardingState(
      { ...facFinalTimetable.user, deskDiscoverySkipped: true },
      true,
      { facultyTimetableRecord: null }
    );
    assert.equal(facCompleted.step, 'completed');
    assert.equal(facCompleted.route, '/faculty');
    assert.equal(facCompleted.user.onboardingCompleted, true);
  });

  it('prevents users with finalized timetables or completed onboarding from reverting to profile_completion', () => {
    const staleFlagStudent: User = {
      ...baseStudent,
      emailVerified: true,
      profileCompleted: false,
      onboardingCompleted: true
    };
    assert.equal(hasCompletedRequiredProfile(staleFlagStudent, true), true);
    const res = reconcileUserOnboardingState(staleFlagStudent, true, {
      studentTimetableRecord: {
        uid: 'stu-1',
        status: 'FINALIZED',
        schedule: {
          Monday: [{ periodNumber: 1, timeRange: '08:00 AM – 09:30 AM', title: 'OS', type: 'lecture' }]
        }
      }
    });
    assert.equal(res.step, 'completed');
    assert.equal(res.route, '/student/dashboard');
    assert.equal(res.reconcilePatch.profileCompleted, true);
  });

  it('inspects legacy users with missing onboarding fields instead of resetting or blocking them', () => {
    const legacyStudent = {
      id: 'legacy-stu',
      name: 'Priya',
      email: 'priya@sec.edu',
      role: 'student' as const,
      department: 'IT',
      regNumber: '202201001',
      avatar: '',
      status: 'free' as const,
      timetableSubmitted: true
    } as User;

    const resCompleted = reconcileUserOnboardingState(legacyStudent, true, {
      studentTimetableRecord: {
        uid: 'legacy-stu',
        schedule: {
          Monday: [{ periodNumber: 1, timeRange: '08:00 AM – 09:30 AM', title: 'DBMS', type: 'lecture' }]
        }
      }
    });
    assert.equal(resCompleted.step, 'completed');
    assert.equal(resCompleted.route, '/student/dashboard');
    assert.equal(resCompleted.reconcilePatch.profileCompleted, true);
    assert.equal(resCompleted.reconcilePatch.timetableCompleted, true);
    assert.equal(resCompleted.reconcilePatch.onboardingCompleted, true);

    const legacyIncomplete = reconcileUserOnboardingState(
      { ...legacyStudent, timetableSubmitted: false },
      true,
      { studentTimetableRecord: null }
    );
    assert.equal(legacyIncomplete.step, 'timetable_setup');
    assert.equal(legacyIncomplete.route, '/student/timetable');

    const legacyFaculty = {
      id: 'legacy-fac',
      name: 'Dr. Meena',
      email: 'meena@sec.edu',
      role: 'faculty' as const,
      department: 'Computer Science & Engineering',
      employeeId: 'FAC222',
      avatar: '',
      status: 'free' as const
    } as User;
    const facRes = reconcileUserOnboardingState(legacyFaculty, true, { facultyTimetableRecord: null });
    assert.equal(facRes.step, 'timetable_setup');
    assert.equal(facRes.route, '/faculty/timetable');
    assert.equal(facRes.reconcilePatch.profileCompleted, true);
  });

  it('blocks Back navigation into /profile/complete, /verify-email, and cross-role routes', () => {
    assert.equal(
      isSafePreviousPathForSession('/profile/complete', '/student/timetable', true, 'student', null, false, true),
      false
    );
    assert.equal(
      isSafePreviousPathForSession('/verify-email', '/profile/complete', true, 'faculty', null, false, false),
      false
    );
    assert.equal(
      isSafePreviousPathForSession('/faculty/desks', '/faculty', true, 'faculty', null, true, true),
      false
    );
    assert.equal(
      isSafePreviousPathForSession('/faculty', '/student/dashboard', true, 'student', null, false, true),
      false
    );
  });
});
