import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../types/index.ts';
import {
  getRouteForOnboardingStep,
  reconcileUserOnboardingState,
  resolveOnboardingStep
} from './onboardingProgress.ts';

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
  });

  it('routes profile-completed user without timetable to timetable setup', () => {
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
  });
});
