import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Bell, Calendar, Compass, Layers, LayoutDashboard } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getNavItemsForRole, NavIconKey, resolveActiveNavId } from '../../config/navigation';

type BottomNavIconKey = NavIconKey | 'alerts';

const renderBottomIcon = (icon: BottomNavIconKey, active: boolean) => {
  const iconClass = `w-[18px] h-[18px] shrink-0 transition-colors ${
    active ? 'text-[#2563EB]' : 'text-slate-400'
  }`;

  switch (icon) {
    case 'dashboard':
      return <LayoutDashboard className={iconClass} />;
    case 'discover':
      return <Compass className={iconClass} />;
    case 'desks':
      return <Layers className={iconClass} />;
    case 'timetable':
      return <Calendar className={iconClass} />;
    case 'alerts':
      return <Bell className={iconClass} />;
  }
};

export const BottomNav: React.FC = () => {
  const location = useLocation();
  const { currentUser } = useApp();

  const roleNavItems = getNavItemsForRole(currentUser.role).map(item => ({
    ...item,
    mobileLabel:
      item.id === 'student-discover-desks'
        ? 'Discover'
        : item.id === 'student-timetable'
        ? 'Timetable'
        : item.label,
    icon: item.icon as BottomNavIconKey
  }));

  const bottomNavItems = [
    ...roleNavItems,
    {
      id: 'alerts',
      label: 'Alerts',
      mobileLabel: 'Alerts',
      path: '/notifications',
      icon: 'alerts' as BottomNavIconKey,
      end: false
    }
  ];

  const resolvedActiveId =
    location.pathname === '/notifications'
      ? 'alerts'
      : resolveActiveNavId(currentUser.role, location.pathname, location.hash);

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200/80 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[0_-1px_4px_rgba(15,23,42,0.04)] grid grid-cols-4 gap-1"
    >
      {bottomNavItems.map(item => {
        const active = resolvedActiveId === item.id;

        return (
          <NavLink
            key={item.id}
            to={item.path}
            end={item.end}
            onClick={() => {
              if (item.id === 'student-discover-desks' && location.pathname === '/student/dashboard') {
                document.getElementById('available-desks')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              } else if (item.id === 'student-dashboard' && location.pathname === '/student/dashboard') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              } else if (item.id === 'faculty-dashboard' && location.pathname === '/faculty') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            aria-current={active ? 'page' : undefined}
            className={`w-full flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition-colors cursor-pointer ${
              active
                ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                : 'bg-transparent text-slate-500 hover:text-[#14264B] font-medium'
            }`}
          >
            {renderBottomIcon(item.icon, active)}
            <span className="text-[11px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full">
              {item.mobileLabel}
            </span>
          </NavLink>
        );
      })}
    </nav>
  );
};
