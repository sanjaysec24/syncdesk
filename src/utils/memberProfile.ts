import {
  DayOfWeek,
  DayTimetable,
  FacultyClassEntry,
  PeriodSlot,
  Role,
  STANDARD_PERIODS,
  User
} from '../types';
import { isSafeImageUrl } from './cloudinaryMedia';
import { normalizeTelPhone, normalizeWhatsAppUrl } from './groupGovernance';
import {
  buildGithubProfileUrl,
  extractGithubUsername,
  isValidGithubUsername,
  isValidLinkedinProfileUrl
} from './profileOnboarding';
import { resolveUserDisplayName } from './userDisplayName';

export interface MemberProfileRouteContext {
  deskId?: string | null;
  groupId?: string | null;
  from?: string | null;
}

const isSafeInternalReturnPath = (rawPath?: string | null): boolean => {
  if (!rawPath || typeof rawPath !== 'string') return false;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return false;
  if (trimmed.includes('://')) return false;
  const base = trimmed.split('#')[0].split('?')[0];
  if (
    base.startsWith('/login') ||
    base.startsWith('/register') ||
    base === '/verify-email' ||
    base === '/profile/complete'
  ) {
    return false;
  }
  return true;
};

export const buildMemberProfilePath = (
  memberUid: string,
  context?: MemberProfileRouteContext
): string => {
  const cleanUid = encodeURIComponent(String(memberUid || '').trim());
  const cleanDeskId = context?.deskId?.trim();
  const cleanGroupId = context?.groupId?.trim();

  let basePath = `/members/${cleanUid}`;
  if (cleanDeskId && cleanGroupId) {
    basePath = `/desks/${encodeURIComponent(cleanDeskId)}/groups/${encodeURIComponent(cleanGroupId)}/members/${cleanUid}`;
  } else if (cleanDeskId) {
    basePath = `/desks/${encodeURIComponent(cleanDeskId)}/members/${cleanUid}`;
  }

  if (isSafeInternalReturnPath(context?.from)) {
    return `${basePath}?from=${encodeURIComponent(context!.from!.trim())}`;
  }

  return basePath;
};

export const resolveMemberProfileBackPath = (params: {
  deskId?: string | null;
  groupId?: string | null;
  from?: string | null;
  isAdmin?: boolean;
}): string => {
  if (isSafeInternalReturnPath(params.from)) {
    return params.from!.trim();
  }
  const cleanDeskId = params.deskId?.trim();
  const cleanGroupId = params.groupId?.trim();

  if (cleanDeskId && cleanGroupId) {
    return `/desks/${cleanDeskId}/groups/${cleanGroupId}`;
  }
  if (cleanGroupId) {
    return `/groups/${cleanGroupId}`;
  }
  if (cleanDeskId) {
    return `/desks/${cleanDeskId}/members`;
  }
  if (params.isAdmin) {
    return '/admin/users';
  }
  return '/members';
};

export const sanitizeSafeHttpUrl = (rawUrl?: string | null): string | null => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
};

export const extractMemberLinkedinProfile = (rawLinkedin?: string | null): string | null => {
  const safeUrl = sanitizeSafeHttpUrl(rawLinkedin);
  if (!safeUrl) return null;
  return isValidLinkedinProfileUrl(safeUrl) ? safeUrl : null;
};

export const extractMemberGithubProfile = (
  rawGithub?: string | null
): { username: string; url: string } | null => {
  if (!rawGithub || typeof rawGithub !== 'string') return null;
  const trimmed = rawGithub.trim();
  if (!trimmed) return null;

  const username = extractGithubUsername(trimmed);
  if (!username || !isValidGithubUsername(username)) {
    return null;
  }

  const url = buildGithubProfileUrl(username);
  if (!url) return null;

  return { username, url };
};

export interface MemberProfileViewer {
  uid: string;
  isAdmin: boolean;
}

export type PublicMemberAccessStatus =
  | 'allowed'
  | 'not_found'
  | 'private'
  | 'restricted'
  | 'unavailable';

export interface SanitizedPublicMemberProfile {
  status: PublicMemberAccessStatus;
  reason: string | null;
  isOwner: boolean;
  isAdminViewer: boolean;
  canEditProfile: boolean;
  editProfilePath: string | null;
  uid: string;
  name: string;
  role: Role;
  department: string | null;
  year: string | null;
  designation: string | null;
  identityLabel: 'Registration Number' | 'Faculty ID' | null;
  identityValue: string | null;
  currentLocation: string | null;
  bio: string | null;
  avatar: string | null;
  coverPhoto: string | null;
  coverPosition: string | null;
  emailVerified: boolean;
  liveStatus: User['status'];
  email: string | null;
  phone: string | null;
  telHref: string | null;
  whatsappDisplay: string | null;
  whatsappHref: string | null;
  linkedinUrl: string | null;
  github: { username: string; url: string } | null;
  skills: string[];
  interests: string[];
  areasOfExpertise: string[];
  hasAboutSection: boolean;
  hasAcademicBaseFields: boolean;
  hasSkillsInterestsTags: boolean;
  hasSocialSection: boolean;
  hasContactSection: boolean;
}

const cleanTagList = (values?: unknown): string[] => {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  values.forEach(item => {
    if (typeof item !== 'string') return;
    const trimmed = item.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
  });
  return cleaned;
};

export const sanitizePublicMemberProfile = (
  targetUser: User | null | undefined,
  viewer: MemberProfileViewer
): SanitizedPublicMemberProfile => {
  const emptyResult = (
    status: PublicMemberAccessStatus,
    reason: string | null,
    overrides?: Partial<SanitizedPublicMemberProfile>
  ): SanitizedPublicMemberProfile => ({
    status,
    reason,
    isOwner: false,
    isAdminViewer: Boolean(viewer.isAdmin),
    canEditProfile: false,
    editProfilePath: null,
    uid: targetUser?.id || '',
    name: resolveUserDisplayName(targetUser, 'User'),
    role: targetUser?.role || 'student',
    department: null,
    year: null,
    designation: null,
    identityLabel: null,
    identityValue: null,
    currentLocation: null,
    bio: null,
    avatar: null,
    coverPhoto: null,
    coverPosition: null,
    emailVerified: false,
    liveStatus: 'offline',
    email: null,
    phone: null,
    telHref: null,
    whatsappDisplay: null,
    whatsappHref: null,
    linkedinUrl: null,
    github: null,
    skills: [],
    interests: [],
    areasOfExpertise: [],
    hasAboutSection: false,
    hasAcademicBaseFields: false,
    hasSkillsInterestsTags: false,
    hasSocialSection: false,
    hasContactSection: false,
    ...overrides
  });

  if (!targetUser || !targetUser.id) {
    return emptyResult('not_found', 'Member profile could not be found in Sync Desk.');
  }

  const isOwner = Boolean(viewer.uid && viewer.uid === targetUser.id);
  const isAdminViewer = Boolean(viewer.isAdmin);
  const isDeactivatedOrDeleted = Boolean(
    targetUser.isDeleted ||
      targetUser.isDisabled ||
      targetUser.accountStatus === 'deactivated'
  );

  if (isDeactivatedOrDeleted && !isAdminViewer) {
    return emptyResult('unavailable', 'This member account is no longer active.', {
      isOwner
    });
  }

  if (targetUser.role === 'admin' && !isOwner && !isAdminViewer) {
    return emptyResult(
      'restricted',
      'Administrator profiles are not publicly viewable from member directories.',
      { isOwner }
    );
  }

  if (targetUser.privacySettings?.publicProfileEnabled === false && !isOwner && !isAdminViewer) {
    return emptyResult(
      'private',
      'This member has restricted their public profile visibility in privacy settings.',
      { isOwner }
    );
  }

  const privacy = targetUser.privacySettings;
  const allowEmail = isOwner || isAdminViewer || privacy?.showEmail !== false;
  const allowPhone = isOwner || isAdminViewer || privacy?.showPhone !== false;
  const allowWhatsapp = isOwner || isAdminViewer || privacy?.showWhatsapp !== false;

  const email = allowEmail && targetUser.email?.trim() ? targetUser.email.trim() : null;

  const normalizedPhone = allowPhone ? normalizeTelPhone(targetUser.phone) : null;
  const phone = normalizedPhone && targetUser.phone?.trim() ? targetUser.phone.trim() : null;
  const telHref = normalizedPhone ? `tel:${normalizedPhone}` : null;

  const whatsappHref = allowWhatsapp
    ? normalizeWhatsAppUrl(targetUser.whatsappNumber, undefined)
    : null;
  const whatsappDisplay =
    whatsappHref && targetUser.whatsappNumber?.trim()
      ? targetUser.whatsappNumber.trim()
      : null;

  const linkedinUrl = extractMemberLinkedinProfile(targetUser.linkedinUrl);
  const github = extractMemberGithubProfile(targetUser.githubUrl);

  const bio = targetUser.bio?.trim() ? targetUser.bio.trim() : null;
  const department = targetUser.department?.trim() ? targetUser.department.trim() : null;
  const year =
    targetUser.role === 'student' && targetUser.year?.trim() ? targetUser.year.trim() : null;
  const designation =
    targetUser.role === 'faculty' && targetUser.designation?.trim()
      ? targetUser.designation.trim()
      : null;

  const identityLabel =
    targetUser.role === 'faculty'
      ? 'Faculty ID'
      : targetUser.role === 'student'
      ? 'Registration Number'
      : null;
  const identityValue =
    targetUser.role === 'faculty'
      ? targetUser.employeeId?.trim() || null
      : targetUser.role === 'student'
      ? targetUser.regNumber?.trim() || null
      : null;

  const currentLocation = targetUser.currentLocation?.trim()
    ? targetUser.currentLocation.trim()
    : null;

  const avatar =
    targetUser.avatar && targetUser.avatar.trim() && isSafeImageUrl(targetUser.avatar)
      ? targetUser.avatar.trim()
      : null;
  const coverPhoto =
    targetUser.coverPhoto && targetUser.coverPhoto.trim() && isSafeImageUrl(targetUser.coverPhoto)
      ? targetUser.coverPhoto.trim()
      : null;
  const coverPosition = targetUser.coverPosition?.trim() ? targetUser.coverPosition.trim() : null;

  const skills = cleanTagList(targetUser.skills);
  const interests = cleanTagList(targetUser.interests);
  const areasOfExpertise =
    targetUser.role === 'faculty' ? cleanTagList(targetUser.areasOfExpertise) : [];

  const canEditProfile =
    isOwner && (targetUser.role === 'student' || targetUser.role === 'faculty');
  const editProfilePath = canEditProfile
    ? targetUser.role === 'faculty'
      ? '/faculty/profile'
      : '/student/profile'
    : null;

  const hasAboutSection = Boolean(bio);
  const hasAcademicBaseFields = Boolean(
    department || year || designation || identityValue || currentLocation
  );
  const hasSkillsInterestsTags =
    skills.length > 0 || interests.length > 0 || areasOfExpertise.length > 0;
  const hasSocialSection = Boolean(linkedinUrl || github);
  const hasContactSection = Boolean(email || telHref || whatsappHref);

  return {
    status: 'allowed',
    reason: null,
    isOwner,
    isAdminViewer,
    canEditProfile,
    editProfilePath,
    uid: targetUser.id,
    name: resolveUserDisplayName(targetUser, 'User'),
    role: targetUser.role || 'student',
    department,
    year,
    designation,
    identityLabel,
    identityValue,
    currentLocation,
    bio,
    avatar,
    coverPhoto,
    coverPosition,
    emailVerified: Boolean(targetUser.emailVerified),
    liveStatus: targetUser.status || 'offline',
    email,
    phone,
    telHref,
    whatsappDisplay,
    whatsappHref,
    linkedinUrl,
    github,
    skills,
    interests,
    areasOfExpertise,
    hasAboutSection,
    hasAcademicBaseFields,
    hasSkillsInterestsTags,
    hasSocialSection,
    hasContactSection
  };
};

export const canViewerShowDirectoryPhone = (user: Pick<User, 'phone' | 'privacySettings'>): boolean => {
  if (user.privacySettings?.publicProfileEnabled === false) return false;
  if (user.privacySettings?.showPhone === false) return false;
  return Boolean(normalizeTelPhone(user.phone));
};

const DISPLAY_DAYS: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

export interface RawMemberTimetableDoc {
  schedule?: DayTimetable | null;
  facultyClasses?: FacultyClassEntry[];
  facultyTimetableClasses?: FacultyClassEntry[];
  weeklyOffDays?: DayOfWeek[];
  classes?: Array<{
    subCode?: string;
    subName?: string;
    days?: DayOfWeek[];
    slots?: string[];
  }>;
  status?: string;
}

export const buildMemberDisplayTimetable = (
  rawDoc: RawMemberTimetableDoc | null | undefined,
  user?: Partial<User> | null
): DayTimetable | null => {
  const schedule = rawDoc?.schedule;
  const hasScheduleEntries = Boolean(
    schedule &&
      DISPLAY_DAYS.some(day => Array.isArray(schedule[day]) && schedule[day].length > 0)
  );
  if (hasScheduleEntries && schedule) {
    return schedule;
  }

  const facultyClasses = Array.isArray(rawDoc?.facultyClasses)
    ? rawDoc!.facultyClasses
    : Array.isArray(rawDoc?.facultyTimetableClasses)
    ? rawDoc!.facultyTimetableClasses
    : Array.isArray(user?.facultyTimetableClasses)
    ? user!.facultyTimetableClasses!
    : [];

  const weeklyOffDays = Array.isArray(rawDoc?.weeklyOffDays)
    ? rawDoc!.weeklyOffDays
    : Array.isArray(user?.weeklyOffDays)
    ? user!.weeklyOffDays!
    : [];

  const studentClasses = Array.isArray(rawDoc?.classes) ? rawDoc!.classes : [];

  const hasFacultyData =
    facultyClasses.length > 0 ||
    weeklyOffDays.length > 0 ||
    (user?.role === 'faculty' && Boolean(user?.timetableSubmitted || user?.timetableCompleted));

  if (!hasFacultyData && studentClasses.length === 0) {
    return null;
  }

  const built = {} as DayTimetable;
  DISPLAY_DAYS.forEach(day => {
    const isWeeklyOff = weeklyOffDays.includes(day);
    const slots: PeriodSlot[] = STANDARD_PERIODS.map((meta, idx) => {
      const periodId = `P${meta.periodNumber}`;
      if (isWeeklyOff) {
        return {
          periodNumber: meta.periodNumber,
          timeRange: meta.timeRange,
          title: 'Weekly Off',
          type: 'free'
        };
      }

      const fc = facultyClasses.find(
        c => c.day === day && (c.periodId === periodId || c.slotId === periodId)
      );
      if (fc) {
        return {
          periodNumber: meta.periodNumber,
          timeRange: meta.timeRange,
          title: fc.subName || fc.subCode || `Class (${periodId})`,
          code: fc.subCode || undefined,
          type: fc.slotTag && /lab/i.test(fc.slotTag) ? 'lab' : 'lecture'
        };
      }

      const sc = studentClasses.find(
        c =>
          Array.isArray(c.days) &&
          c.days.includes(day) &&
          Array.isArray(c.slots) &&
          c.slots.includes(periodId)
      );
      if (sc) {
        return {
          periodNumber: meta.periodNumber,
          timeRange: meta.timeRange,
          title: sc.subName || sc.subCode || `Class (${periodId})`,
          code: sc.subCode || undefined,
          type: 'lecture'
        };
      }

      return {
        periodNumber: meta.periodNumber,
        timeRange: meta.timeRange,
        title: idx >= 0 ? 'Free Slot' : 'Free Slot',
        type: 'free'
      };
    });

    built[day] = slots;
  });

  return built;
};
