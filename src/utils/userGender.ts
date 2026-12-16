import { AdminTier, Role, User, UserGender } from '../types';

export interface StudentWelcomeTheme {
  gender: UserGender | null;
  desktopImage: string | null;
  desktopImageWidth: number;
  desktopImageHeight: number;
  mobileImage: string | null;
  mobileImageWidth: number;
  mobileImageHeight: number;
  shellClasses: string;
  mobileContainerClasses: string;
  mobileFeatherClasses: string;
  tabletFeatherClasses: string;
  badgeClasses: string;
  nameHighlightClass: string;
  primaryButtonClasses: string;
  secondaryButtonClasses: string;
  secondaryIconClass: string;
}

export const normalizeUserGender = (value: unknown): UserGender | null => {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'male') return 'male';
  if (normalized === 'female') return 'female';
  return null;
};

export const isValidUserGender = (value: unknown): value is UserGender => {
  return normalizeUserGender(value) !== null;
};

export const formatUserGenderLabel = (value: unknown): string => {
  const normalized = normalizeUserGender(value);
  if (normalized === 'male') return 'Male';
  if (normalized === 'female') return 'Female';
  return 'Not specified';
};

const AUTH_OR_PUBLIC_PATHS = new Set([
  '/',
  '/welcome',
  '/login',
  '/login/student',
  '/login/faculty',
  '/login/admin',
  '/register',
  '/register/student',
  '/register/faculty',
  '/verify-email'
]);

export const shouldShowGenderSelectionModal = (params: {
  isAuthenticated: boolean;
  loadingAuth: boolean;
  authProfileError: string | null;
  verifiedAdminTier: AdminTier | null;
  user: Pick<User, 'id' | 'role' | 'gender'> | null | undefined;
  pathname?: string;
}): boolean => {
  if (!params.isAuthenticated || params.loadingAuth || Boolean(params.authProfileError)) {
    return false;
  }
  if (params.verifiedAdminTier) {
    return false;
  }
  const user = params.user;
  if (!user || !user.id) {
    return false;
  }
  const role: Role | undefined = user.role;
  if (role !== 'student' && role !== 'faculty') {
    return false;
  }
  if (params.pathname && AUTH_OR_PUBLIC_PATHS.has(params.pathname)) {
    return false;
  }
  return !isValidUserGender(user.gender);
};

export const getStudentWelcomeTheme = (
  genderValue: unknown,
  loadingGender = false
): StudentWelcomeTheme => {
  const gender = loadingGender ? null : normalizeUserGender(genderValue);

  if (gender === 'female') {
    return {
      gender: 'female',
      desktopImage: '/fm.webp',
      desktopImageWidth: 2152,
      desktopImageHeight: 522,
      mobileImage: '/fm2.webp',
      mobileImageWidth: 2100,
      mobileImageHeight: 749,
      shellClasses:
        'border-[#DDD6FE]/90 bg-gradient-to-r from-[#F3E8FF] via-[#F7F1FF] to-[#EDE9FE] shadow-[0_8px_28px_rgba(124,58,237,0.08)]',
      mobileContainerClasses: 'bg-gradient-to-r from-[#F3E8FF] via-[#F5ECFF] to-[#EDE5FF]',
      mobileFeatherClasses: 'bg-gradient-to-r from-[#F3E8FF] via-[#F5ECFF]/92 to-transparent',
      tabletFeatherClasses: 'bg-gradient-to-r from-[#F3E8FF]/92 via-[#F6F0FF]/70 to-transparent',
      badgeClasses: 'bg-white/95 border-[#DDD6FE] text-[#7C3AED]',
      nameHighlightClass: 'text-[#7C3AED]',
      primaryButtonClasses:
        'bg-[#7C3AED] hover:bg-[#6D28D9] text-white shadow-[0_6px_16px_rgba(124,58,237,0.24)] focus-visible:ring-[#7C3AED]',
      secondaryButtonClasses:
        'bg-white/95 hover:bg-[#F3E8FF]/70 text-[#4C1D95] border border-[#DDD6FE] focus-visible:ring-[#7C3AED]',
      secondaryIconClass: 'text-[#6D28D9]'
    };
  }

  if (gender === 'male') {
    return {
      gender: 'male',
      desktopImage: '/mm.webp',
      desktopImageWidth: 2172,
      desktopImageHeight: 534,
      mobileImage: '/mm2.webp',
      mobileImageWidth: 1910,
      mobileImageHeight: 823,
      shellClasses:
        'border-blue-100/90 bg-gradient-to-r from-[#EEF4FF] via-[#E8F1FF] to-[#DFECFF] shadow-[0_8px_28px_rgba(37,99,235,0.06)]',
      mobileContainerClasses: 'bg-gradient-to-r from-[#DCEBFF] via-[#E5F0FF] to-[#D8E9FF]',
      mobileFeatherClasses: 'bg-gradient-to-r from-[#DCEBFF] via-[#E4EFFE]/90 to-transparent',
      tabletFeatherClasses: 'bg-gradient-to-r from-[#EEF4FF]/90 via-[#EBF2FF]/65 to-transparent',
      badgeClasses: 'bg-white/95 border-blue-100 text-[#2563EB]',
      nameHighlightClass: 'text-[#2563EB]',
      primaryButtonClasses:
        'bg-[#2563EB] hover:bg-blue-700 text-white shadow-[0_6px_16px_rgba(37,99,235,0.22)] focus-visible:ring-[#2563EB]',
      secondaryButtonClasses:
        'bg-white/95 hover:bg-slate-50 text-[#14264B] border border-slate-200/90 focus-visible:ring-[#2563EB]',
      secondaryIconClass: 'text-[#14264B]'
    };
  }

  // Neutral non-gendered fallback while profile loads or before mandatory selection completes
  return {
    gender: null,
    desktopImage: null,
    desktopImageWidth: 2172,
    desktopImageHeight: 534,
    mobileImage: null,
    mobileImageWidth: 1910,
    mobileImageHeight: 823,
    shellClasses:
      'border-slate-200/80 bg-gradient-to-r from-[#F8FAFC] via-[#F3F6FB] to-[#EEF2F7] shadow-[0_8px_28px_rgba(15,23,42,0.04)]',
    mobileContainerClasses: 'bg-gradient-to-r from-[#F8FAFC] via-[#F3F6FB] to-[#EEF2F7]',
    mobileFeatherClasses: 'bg-gradient-to-r from-[#F8FAFC] via-[#F3F6FB]/90 to-transparent',
    tabletFeatherClasses: 'bg-gradient-to-r from-[#F8FAFC]/90 via-[#F3F6FB]/65 to-transparent',
    badgeClasses: 'bg-white/95 border-slate-200 text-[#14264B]',
    nameHighlightClass: 'text-[#14264B]',
    primaryButtonClasses:
      'bg-[#14264B] hover:bg-slate-800 text-white shadow-[0_6px_16px_rgba(20,38,75,0.16)] focus-visible:ring-[#14264B]',
    secondaryButtonClasses:
      'bg-white/95 hover:bg-slate-50 text-[#14264B] border border-slate-200/90 focus-visible:ring-[#14264B]',
    secondaryIconClass: 'text-[#14264B]'
  };
};
