import { AdminTier, Role } from '../types';

export type NavIconKey = 'dashboard' | 'discover' | 'desks' | 'timetable';

export interface NavItemConfig {
  id: string;
  label: string;
  path: string;
  icon: NavIconKey;
  end?: boolean;
}

export const STUDENT_NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'student-dashboard',
    label: 'Dashboard',
    path: '/student/dashboard',
    icon: 'dashboard',
    end: true
  },
  {
    id: 'student-discover-desks',
    label: 'Discover Desks',
    path: '/student/dashboard#available-desks',
    icon: 'discover'
  },
  {
    id: 'student-timetable',
    label: 'My Timetable',
    path: '/student/timetable',
    icon: 'timetable'
  }
];

export const FACULTY_NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'faculty-dashboard',
    label: 'Dashboard',
    path: '/faculty',
    icon: 'dashboard',
    end: true
  },
  {
    id: 'faculty-my-desks',
    label: 'My Desks',
    path: '/faculty#my-desks',
    icon: 'desks'
  },
  {
    id: 'faculty-timetable',
    label: 'Timetable',
    path: '/faculty/timetable',
    icon: 'timetable'
  }
];

export const getNavItemsForRole = (role: Role): NavItemConfig[] => {
  if (role === 'faculty') return FACULTY_NAV_ITEMS;
  if (role === 'student') return STUDENT_NAV_ITEMS;
  return [];
};

const isDeskNestedRoute = (pathname: string): boolean => {
  return (
    pathname === '/workspace' ||
    pathname.startsWith('/desk/') ||
    pathname.startsWith('/desks/') ||
    pathname === '/members' ||
    pathname.startsWith('/members/') ||
    pathname === '/groups' ||
    pathname.startsWith('/groups/')
  );
};

export const resolveActiveNavId = (
  role: Role,
  pathname: string,
  hash: string
): string | null => {
  if (role === 'faculty') {
    if (pathname.startsWith('/faculty/timetable') || pathname === '/timetable/manage') {
      return 'faculty-timetable';
    }
    if ((pathname === '/faculty' && hash === '#my-desks') || isDeskNestedRoute(pathname)) {
      return 'faculty-my-desks';
    }
    if (
      pathname === '/faculty' ||
      pathname === '/notifications' ||
      pathname === '/activity' ||
      pathname === '/chat' ||
      pathname === '/profile/complete'
    ) {
      return 'faculty-dashboard';
    }
    return null;
  }

  if (role === 'student') {
    if (pathname === '/student/dashboard' && hash === '#available-desks') {
      return 'student-discover-desks';
    }
    if (
      pathname.startsWith('/student/timetable') ||
      pathname === '/timetable/submit' ||
      pathname === '/timetable/manage'
    ) {
      return 'student-timetable';
    }
    if (
      pathname === '/student/dashboard' ||
      isDeskNestedRoute(pathname) ||
      pathname === '/notifications' ||
      pathname === '/activity' ||
      pathname === '/chat' ||
      pathname === '/profile/complete'
    ) {
      return 'student-dashboard';
    }
    return null;
  }

  return null;
};

export const getRoleDashboardPath = (
  role: Role,
  verifiedAdminTier?: AdminTier | null
): string => {
  if (role === 'admin' && verifiedAdminTier) return '/admin/dashboard';
  if (role === 'faculty') return '/faculty';
  if (role === 'student') return '/student/dashboard';
  return '/';
};

const ROOT_NO_BACK_PATHS = new Set([
  '/',
  '/welcome',
  '/student/dashboard',
  '/faculty',
  '/admin',
  '/admin/dashboard'
]);

export const isRootNoBackPath = (pathname: string): boolean => {
  return ROOT_NO_BACK_PATHS.has(pathname);
};

const AUTH_GATE_PATHS = [
  '/login',
  '/login/student',
  '/login/faculty',
  '/login/admin',
  '/register',
  '/register/student',
  '/register/faculty',
  '/verify-email'
];

export const isSafePreviousPathForSession = (
  candidatePath: string,
  currentPath: string,
  isAuthenticated: boolean,
  role: Role,
  verifiedAdminTier?: AdminTier | null,
  facultyOnboardingCompleted?: boolean,
  profileCompleted?: boolean
): boolean => {
  const cleanCandidate = candidatePath.split('#')[0].split('?')[0];
  const cleanCurrent = currentPath.split('#')[0].split('?')[0];

  if (!cleanCandidate || cleanCandidate === cleanCurrent) {
    return false;
  }

  // Prevent authenticated users from bouncing back into login/register/verification gates
  if (isAuthenticated) {
    if (AUTH_GATE_PATHS.some(prefix => cleanCandidate === prefix || cleanCandidate.startsWith(`${prefix}/`))) {
      return false;
    }

    if (cleanCandidate === '/' || cleanCandidate === '/welcome') {
      return false;
    }

    if (profileCompleted && cleanCandidate === '/profile/complete') {
      return false;
    }

    if (role === 'student') {
      if (cleanCandidate.startsWith('/admin') || cleanCandidate.startsWith('/faculty')) {
        return false;
      }
    } else if (role === 'faculty') {
      if (cleanCandidate.startsWith('/admin') || cleanCandidate.startsWith('/student')) {
        return false;
      }
      if (facultyOnboardingCompleted && cleanCandidate === '/faculty/desks') {
        return false;
      }
    } else if (role === 'admin' && verifiedAdminTier) {
      if (cleanCandidate.startsWith('/student') || cleanCandidate.startsWith('/faculty')) {
        return false;
      }
    }
  }

  return true;
};

export const resolveDefaultFallbackPath = (
  currentPathname: string,
  isAuthenticated: boolean,
  role: Role,
  verifiedAdminTier?: AdminTier | null
): string => {
  if (currentPathname.startsWith('/admin')) {
    return currentPathname === '/admin/login' || currentPathname === '/login/admin'
      ? '/'
      : '/admin/dashboard';
  }

  if (
    currentPathname.startsWith('/login') ||
    currentPathname.startsWith('/register') ||
    currentPathname === '/verify-email'
  ) {
    return '/';
  }

  if (currentPathname.startsWith('/desks/')) {
    const parts = currentPathname.split('/').filter(Boolean);
    // /desks/:deskId/groups/:groupId/members/:memberId -> /desks/:deskId/groups/:groupId
    if (parts.length >= 6 && parts[2] === 'groups' && parts[4] === 'members') {
      return `/desks/${parts[1]}/groups/${parts[3]}`;
    }
    // /desks/:deskId/groups/:groupId -> /desks/:deskId/groups
    if (parts.length >= 4 && parts[2] === 'groups') {
      return `/desks/${parts[1]}/groups`;
    }
    // /desks/:deskId/members/:memberId -> /desks/:deskId/members
    if (parts.length >= 4 && parts[2] === 'members') {
      return `/desks/${parts[1]}/members`;
    }
    // /desks/:deskId/groups or /desks/:deskId/members -> /desk/:deskId
    if (parts.length >= 3) {
      return `/desk/${parts[1]}`;
    }
  }

  if (currentPathname.startsWith('/groups/')) {
    return '/groups';
  }

  if (currentPathname.startsWith('/members/')) {
    return role === 'admin' && verifiedAdminTier ? '/admin/users' : '/members';
  }

  if (currentPathname === '/timetable/submit') {
    return '/student/dashboard';
  }

  if (isAuthenticated) {
    return getRoleDashboardPath(role, verifiedAdminTier);
  }

  return '/';
};
