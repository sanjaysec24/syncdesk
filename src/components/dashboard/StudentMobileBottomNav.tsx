import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Calendar, Compass, Home, User } from 'lucide-react';

interface StudentMobileBottomNavProps {
  onDiscoverClick: () => void;
}

export const StudentMobileBottomNav: React.FC<StudentMobileBottomNavProps> = ({
  onDiscoverClick
}) => {
  const location = useLocation();
  const isDiscoverActive =
    location.pathname === '/student/dashboard' && location.hash === '#available-desks';
  const isDashboardActive =
    location.pathname === '/student/dashboard' && !isDiscoverActive;
  const isTimetableActive =
    location.pathname.startsWith('/student/timetable') ||
    location.pathname === '/timetable/submit' ||
    location.pathname === '/timetable/manage';
  const isProfileActive = location.pathname.startsWith('/student/profile');

  const navItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      to: '/student/dashboard',
      active: isDashboardActive,
      icon: Home,
      onClick: () => {
        if (location.pathname === '/student/dashboard') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    },
    {
      id: 'discover',
      label: 'Discover',
      to: '/student/dashboard#available-desks',
      active: isDiscoverActive,
      icon: Compass,
      onClick: () => {
        onDiscoverClick();
      }
    },
    {
      id: 'timetable',
      label: 'Timetable',
      to: '/student/timetable',
      active: isTimetableActive,
      icon: Calendar,
      onClick: undefined
    },
    {
      id: 'profile',
      label: 'Profile',
      to: '/student/profile',
      active: isProfileActive,
      icon: User,
      onClick: undefined
    }
  ];

  return (
    <nav
      aria-label="Student mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(15,23,42,0.05)] grid grid-cols-4 gap-1"
    >
      {navItems.map(item => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.id}
            to={item.to}
            onClick={item.onClick}
            aria-current={item.active ? 'page' : undefined}
            className={`w-full flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 min-h-[48px] rounded-xl transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              item.active
                ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                : 'bg-transparent text-slate-500 hover:text-[#14264B] font-medium'
            }`}
          >
            <Icon
              className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                item.active ? 'text-[#2563EB]' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span className="text-[11px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full">
              {item.label}
            </span>
          </NavLink>
        );
      })}
    </nav>
  );
};
