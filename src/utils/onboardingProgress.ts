import {
  DayOfWeek,
  DayTimetable,
  FacultyOnboardingStep,
  FacultyTimetableRecord,
  OnboardingStep,
  Role,
  User
} from '../types';

export interface StudentTimetableRecord {
  uid?: string;
  schedule?: DayTimetable | null;
  status?: 'DRAFT' | 'FINALIZED' | 'LOCKED' | string;
  updatedAt?: string;
}

export interface OnboardingResolutionResult {
  user: User;
  step: OnboardingStep;
  facultyStep: FacultyOnboardingStep;
  route: string;
  reconcilePatch: Partial<User>;
}

const WEEKDAYS: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

export function mapFacultyStepToCanonical(step: FacultyOnboardingStep): OnboardingStep {
  switch (step) {
    case 'VERIFY_EMAIL':
      return 'email_verification';
    case 'PROFILE_COMPLETE':
      return 'profile_completion';
    case 'TIMETABLE':
      return 'timetable_setup';
    case 'AVAILABLE_DESKS':
      return 'desk_discovery';
    case 'DASHBOARD':
      return 'completed';
  }
}

export function mapCanonicalToFacultyStep(step: OnboardingStep): FacultyOnboardingStep {
  switch (step) {
    case 'email_verification':
      return 'VERIFY_EMAIL';
    case 'profile_completion':
      return 'PROFILE_COMPLETE';
    case 'timetable_setup':
      return 'TIMETABLE';
    case 'desk_discovery':
      return 'AVAILABLE_DESKS';
    case 'completed':
      return 'DASHBOARD';
  }
}

export function getRouteForOnboardingStep(role: Role, step: OnboardingStep): string {
  if (role === 'admin') {
    return '/admin/dashboard';
  }

  switch (step) {
    case 'email_verification':
      return '/verify-email';
    case 'profile_completion':
      return '/profile/complete';
    case 'timetable_setup':
      return role === 'faculty' ? '/faculty/timetable' : '/student/timetable';
    case 'desk_discovery':
      return role === 'faculty' ? '/faculty/desks' : '/student/dashboard';
    case 'completed':
      return role === 'faculty' ? '/faculty' : '/student/dashboard';
  }
}

export function hasNonFreeScheduleSlots(schedule?: DayTimetable | null): boolean {
  if (!schedule || typeof schedule !== 'object') return false;
  return WEEKDAYS.some(day => {
    const slots = schedule[day];
    if (!Array.isArray(slots)) return false;
    return slots.some(slot => slot && slot.type !== 'free' && Boolean(slot.title?.trim()));
  });
}

export function hasSavedStudentTimetable(
  user: Partial<User>,
  timetableRecord?: StudentTimetableRecord | null
): boolean {
  // When /timetables/{uid} was explicitly read from Firestore:
  if (timetableRecord !== undefined) {
    if (timetableRecord === null) {
      // No document in /timetables/{uid}: only consider complete for explicit legacy finalized flags
      return (
        user.timetableCompleted === true &&
        (user.timetableStatus === 'FINALIZED' || user.onboardingCompleted === true)
      );
    }

    const status = typeof timetableRecord.status === 'string'
      ? timetableRecord.status.toUpperCase()
      : undefined;

    // A draft timetable must NEVER count as completed onboarding
    if (status === 'DRAFT') {
      return false;
    }

    if (status === 'FINALIZED' || status === 'LOCKED') {
      return true;
    }

    // Legacy timetable documents without a status field: inspect actual saved schedule slots
    if (!status && hasNonFreeScheduleSlots(timetableRecord.schedule)) {
      return true;
    }

    return false;
  }

  // Synchronous route-guard evaluation using already-hydrated User state
  if (user.timetableStatus === 'DRAFT') {
    return false;
  }
  if (user.timetableCompleted === true) {
    if (
      user.timetableStatus === 'FINALIZED' ||
      user.timetableStatus === undefined ||
      user.timetableSubmitted === true
    ) {
      return true;
    }
  }
  return Boolean(user.onboardingCompleted === true && user.timetableSubmitted === true);
}

export function hasSavedFacultyTimetable(
  user: Partial<User>,
  timetableRecord?: FacultyTimetableRecord | null
): boolean {
  if (timetableRecord !== undefined) {
    if (timetableRecord === null) {
      return Boolean(
        user.timetableCompleted === true &&
          user.timetableStatus === 'FINALIZED' &&
          Array.isArray(user.facultyTimetableClasses) &&
          user.facultyTimetableClasses.length > 0
      );
    }
    return timetableRecord.status === 'FINALIZED';
  }

  if (user.timetableStatus === 'DRAFT') {
    return false;
  }
  return Boolean(user.timetableCompleted === true && user.timetableStatus === 'FINALIZED');
}

export function hasSavedAdditionalProfileFields(user: Partial<User>): boolean {
  return Boolean(
    user.phone?.trim() ||
      user.whatsappNumber?.trim() ||
      user.linkedinUrl?.trim() ||
      user.githubUrl?.trim() ||
      user.bio?.trim() ||
      (Array.isArray(user.skills) && user.skills.length > 0) ||
      (Array.isArray(user.interests) && user.interests.length > 0) ||
      (Array.isArray(user.areasOfExpertise) && user.areasOfExpertise.length > 0)
  );
}

export function hasCompletedRequiredProfile(
  user: Partial<User>,
  hasFinalizedTimetable: boolean = false
): boolean {
  if (user.profileCompleted === true) {
    return true;
  }

  const hasCoreIdentity = Boolean(user.name?.trim()) && Boolean(user.department?.trim());

  // Users with finalized timetables or completed onboarding must never be kicked back to Step 2
  if (hasCoreIdentity && (hasFinalizedTimetable || user.onboardingCompleted === true)) {
    return true;
  }

  // Explicit incomplete marker (including saved draft progress) keeps user on Step 2 until submitted
  if (user.profileCompleted === false) {
    return false;
  }

  // Legacy users with missing `profileCompleted` field: inspect actual saved profile data
  if (!hasCoreIdentity) return false;

  if (hasSavedAdditionalProfileFields(user)) {
    return true;
  }

  if (user.role === 'faculty') {
    return Boolean(user.employeeId?.trim() || user.designation?.trim());
  }

  return Boolean(user.regNumber?.trim() || user.year?.trim());
}

export function resolveOnboardingStep(
  user: Partial<User>,
  firebaseEmailVerified: boolean,
  records?: {
    studentTimetableRecord?: StudentTimetableRecord | null;
    facultyTimetableRecord?: FacultyTimetableRecord | null;
  }
): OnboardingStep {
  if (user.role === 'admin') {
    return 'completed';
  }

  // 1. Email Verification (Firebase Auth is authoritative when active)
  const isVerified = firebaseEmailVerified || user.emailVerified === true;
  if (!isVerified) {
    return 'email_verification';
  }

  const isFaculty = user.role === 'faculty';
  const timetableDone = isFaculty
    ? hasSavedFacultyTimetable(user, records?.facultyTimetableRecord)
    : hasSavedStudentTimetable(user, records?.studentTimetableRecord);

  // 2. Profile Completion
  const profileDone = hasCompletedRequiredProfile(user, timetableDone);
  if (!profileDone) {
    return 'profile_completion';
  }

  // 3. Timetable Setup (Drafts do NOT satisfy this requirement)
  if (!timetableDone) {
    return 'timetable_setup';
  }

  // 4. Faculty Desk Discovery (optional post-timetable stage) or Completed
  if (isFaculty) {
    const deskStageDone =
      user.onboardingCompleted === true ||
      user.deskDiscoveryCompleted === true ||
      user.deskDiscoverySkipped === true;
    if (!deskStageDone) {
      return 'desk_discovery';
    }
  }

  return 'completed';
}

export function reconcileUserOnboardingState(
  user: User,
  firebaseEmailVerified: boolean,
  records?: {
    studentTimetableRecord?: StudentTimetableRecord | null;
    facultyTimetableRecord?: FacultyTimetableRecord | null;
  }
): OnboardingResolutionResult {
  const reconcilePatch: Partial<User> = {};
  const isFaculty = user.role === 'faculty';

  if (firebaseEmailVerified && user.emailVerified !== true) {
    reconcilePatch.emailVerified = true;
  }

  if (isFaculty) {
    const ft = records?.facultyTimetableRecord;
    if (ft?.status === 'FINALIZED' && (!user.timetableCompleted || user.timetableStatus !== 'FINALIZED')) {
      reconcilePatch.timetableCompleted = true;
      reconcilePatch.timetableSubmitted = true;
      reconcilePatch.timetableStatus = 'FINALIZED';
      reconcilePatch.weeklyOffDays = ft.weeklyOffDays;
      reconcilePatch.facultyTimetableClasses = ft.facultyClasses;
    } else if (ft && ft.status === 'DRAFT') {
      if (user.timetableCompleted === true) {
        reconcilePatch.timetableCompleted = false;
      }
      if (user.timetableStatus !== 'DRAFT') {
        reconcilePatch.timetableStatus = 'DRAFT';
      }
      reconcilePatch.weeklyOffDays = ft.weeklyOffDays;
      reconcilePatch.facultyTimetableClasses = ft.facultyClasses;
    }
  } else {
    const st = records?.studentTimetableRecord;
    if (st !== undefined) {
      const timetableDone = hasSavedStudentTimetable(user, st);
      if (timetableDone && (!user.timetableCompleted || user.timetableStatus !== 'FINALIZED')) {
        reconcilePatch.timetableCompleted = true;
        reconcilePatch.timetableSubmitted = true;
        reconcilePatch.timetableStatus = 'FINALIZED';
      } else if (!timetableDone && st?.status === 'DRAFT') {
        if (user.timetableCompleted) {
          reconcilePatch.timetableCompleted = false;
        }
        if (user.timetableStatus !== 'DRAFT') {
          reconcilePatch.timetableStatus = 'DRAFT';
        }
        if (user.onboardingCompleted) {
          reconcilePatch.onboardingCompleted = false;
        }
      }
    }
  }

  const candidateUser: User = {
    ...user,
    ...reconcilePatch,
    ...(firebaseEmailVerified ? { emailVerified: true } : {})
  };

  const step = resolveOnboardingStep(candidateUser, firebaseEmailVerified, records);
  const facultyStep = mapCanonicalToFacultyStep(step);
  const route = getRouteForOnboardingStep(candidateUser.role, step);

  // Backfill profileCompleted if legacy user already had profile/timetable data
  if (step !== 'email_verification' && step !== 'profile_completion' && candidateUser.profileCompleted !== true) {
    reconcilePatch.profileCompleted = true;
    candidateUser.profileCompleted = true;
  }

  if (candidateUser.onboardingStep !== step) {
    reconcilePatch.onboardingStep = step;
    candidateUser.onboardingStep = step;
  }

  if (isFaculty && candidateUser.currentOnboardingStep !== facultyStep) {
    reconcilePatch.currentOnboardingStep = facultyStep;
    candidateUser.currentOnboardingStep = facultyStep;
  }

  const shouldBeCompleted = step === 'completed';
  if (Boolean(candidateUser.onboardingCompleted) !== shouldBeCompleted) {
    reconcilePatch.onboardingCompleted = shouldBeCompleted;
    candidateUser.onboardingCompleted = shouldBeCompleted;
  }

  return {
    user: candidateUser,
    step,
    facultyStep,
    route,
    reconcilePatch
  };
}
