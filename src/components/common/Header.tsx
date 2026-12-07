import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { InstitutionalLogos } from '../branding/InstitutionalLogos';
import { UserAvatar } from './UserAvatar';
import {
  getNavItemsForRole,
  getRoleDashboardPath,
  NavIconKey,
  NavItemConfig,
  resolveActiveNavId
} from '../../config/navigation';
import {
  Bell,
  Calendar,
  ChevronDown,
  Compass,
  Layers,
  LayoutDashboard,
  LogOut,
  User
} from 'lucide-react';

interface HeaderProps {
  onMyDesksClick?: () => void;
  onDiscoverDesksClick?: () => void;
  activeNavId?: string;
  hideNav?: boolean;
}

const renderNavIcon = (icon: NavIconKey, isActive: boolean) => {
  const iconClass = `w-4 h-4 shrink-0 transition-colors ${
    isActive ? 'text-[#2563EB]' : 'text-slate-400 group-hover:text-slate-600'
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
  }
};

export const Header: React.FC<HeaderProps> = ({
  onMyDesksClick,
  onDiscoverDesksClick,
  activeNavId,
  hideNav = false
}) => {
  const { currentUser, notifications, markNotificationAsRead, logout, verifiedAdminTier } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter(n => !n.read).length;
  const navItems = hideNav ? [] : getNavItemsForRole(currentUser.role);
  const homePath = getRoleDashboardPath(currentUser.role, verifiedAdminTier);
  const resolvedActiveId =
    activeNavId || resolveActiveNavId(currentUser.role, location.pathname, location.hash);

  useEffect(() => {
    setShowNotifications(false);
    setShowProfileMenu(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowNotifications(false);
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleNavClick = (item: NavItemConfig) => {
    if (item.id === 'faculty-my-desks' && location.pathname === '/faculty' && onMyDesksClick) {
      onMyDesksClick();
    } else if (item.id === 'faculty-dashboard' && location.pathname === '/faculty') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (
      item.id === 'student-discover-desks' &&
      location.pathname === '/student/dashboard' &&
      onDiscoverDesksClick
    ) {
      onDiscoverDesksClick();
    } else if (item.id === 'student-dashboard' && location.pathname === '/student/dashboard') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSignOut = async () => {
    const roleAtSignOut = currentUser.role;
    setShowProfileMenu(false);
    await logout();
    if (roleAtSignOut === 'faculty') {
      navigate('/login/faculty', { replace: true });
    } else if (roleAtSignOut === 'admin') {
      navigate('/login/admin', { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

  const isFaculty = currentUser.role === 'faculty';
  const timetablePath = isFaculty ? '/faculty/timetable' : '/student/timetable';
  const profilePath = isFaculty ? '/faculty/profile' : '/student/profile';
  const roleSubtitle = isFaculty
    ? currentUser.designation || 'Faculty'
    : currentUser.year || 'Student';

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] font-['Plus_Jakarta_Sans',sans-serif]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-4">
        {/* Left: Institution & Sync Desk Logos */}
        <div className="flex items-center justify-self-start min-w-0">
          <NavLink
            to={homePath}
            className="flex items-center cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg"
            aria-label="Sync Desk Home"
          >
            <InstitutionalLogos compact />
          </NavLink>
        </div>

        {/* Center: Role-Aware Horizontal Navigation */}
        {navItems.length > 0 ? (
          <nav
            className="hidden md:flex items-center justify-center gap-1 lg:gap-1.5 justify-self-center"
            aria-label="Main navigation"
          >
            {navItems.map(item => {
              const isItemActive = (routerActive: boolean) =>
                resolvedActiveId ? resolvedActiveId === item.id : routerActive;

              return (
                <NavLink
                  key={item.id}
                  to={item.path}
                  end={item.end}
                  onClick={() => handleNavClick(item)}
                  aria-current={resolvedActiveId === item.id ? 'page' : undefined}
                  className={({ isActive }) => {
                    const active = isItemActive(isActive);
                    return `group inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                      active
                        ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                        : 'bg-transparent text-slate-600 hover:text-[#14264B] hover:bg-slate-50 font-medium'
                    }`;
                  }}
                >
                  {({ isActive }) => {
                    const active = isItemActive(isActive);
                    return (
                      <>
                        {renderNavIcon(item.icon, active)}
                        <span>{item.label}</span>
                      </>
                    );
                  }}
                </NavLink>
              );
            })}
          </nav>
        ) : (
          <div className="hidden lg:block" />
        )}

        {/* Right: Notification Bell & User Profile Dropdown */}
        <div className="flex items-center justify-end gap-2 sm:gap-2.5 shrink-0 justify-self-end">
          {/* Notifications Menu */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setShowNotifications(prev => !prev);
                setShowProfileMenu(false);
              }}
              aria-label="Notifications"
              className="relative p-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-[#14264B] transition-colors border border-slate-200/70 cursor-pointer"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 z-50">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h4 className="font-bold text-slate-900 text-sm">Notifications</h4>
                  <span className="text-xs font-semibold text-[#2563EB] tabular-nums">
                    {unreadCount} Unread
                  </span>
                </div>
                <div className="mt-3 space-y-2 max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">No notifications right now.</p>
                  ) : (
                    notifications.map(n => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationAsRead(n.id);
                          setShowNotifications(false);
                          if (n.linkTo) navigate(n.linkTo);
                        }}
                        className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                          n.read
                            ? 'bg-white border-slate-100 text-slate-600'
                            : 'bg-blue-50/50 border-blue-200 text-slate-900'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs text-slate-900 truncate">{n.title}</span>
                          <span className="text-[11px] text-slate-400 shrink-0">{n.timestamp}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">{n.message}</p>
                      </button>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications(false);
                    navigate('/notifications');
                  }}
                  className="w-full mt-3 py-2 text-center text-xs font-bold text-[#2563EB] bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors cursor-pointer"
                >
                  View All Notifications
                </button>
              </div>
            )}
          </div>

          {/* Profile Dropdown */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setShowProfileMenu(prev => !prev);
                setShowNotifications(false);
              }}
              className="flex items-center gap-2 py-1 px-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/70 transition-colors cursor-pointer"
            >
              <UserAvatar
                src={currentUser.avatar}
                name={currentUser.name}
                className="w-8 h-8 border border-white"
                iconClassName="w-4 h-4"
                roundedClassName="rounded-md"
              />
              <div className="text-left hidden sm:block max-w-[140px]">
                <div className="text-xs font-semibold text-slate-900 truncate leading-tight">{currentUser.name}</div>
                <div className="text-[11px] font-medium text-slate-500 truncate leading-tight">{roleSubtitle}</div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70 mb-2 space-y-1">
                  <div className="font-bold text-slate-900 text-sm truncate">{currentUser.name}</div>
                  <div className="text-xs text-slate-500 truncate">{currentUser.email}</div>
                  <div className="text-xs text-slate-600 font-medium pt-0.5">
                    {isFaculty
                      ? `${currentUser.employeeId ? `${currentUser.employeeId} · ` : ''}${currentUser.department || 'Faculty'}`
                      : `${currentUser.regNumber ? `${currentUser.regNumber} · ` : ''}${currentUser.department || 'Student'}`}
                  </div>
                </div>

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      navigate(profilePath);
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <User className="w-4 h-4 text-[#2563EB]" />
                    <span>My Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      navigate(timetablePath);
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <Calendar className="w-4 h-4 text-[#2563EB]" />
                    <span>{isFaculty ? 'Teaching Schedule' : 'My Timetable'}</span>
                  </button>
                </div>

                <div className="border-t border-slate-100 mt-2 pt-2">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-rose-500" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
