import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  ChevronDown,
  ClipboardList,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  ShieldCheck,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { adminDashboardService } from '../../services';
import { NotificationItem } from '../../types';
import { BackButton } from '../common/BackButton';
import { getDisplayNameInitials, resolveUserDisplayName } from '../../utils/userDisplayName';
import { optimizeCloudinaryImageUrl } from '../../utils/cloudinaryMedia';

interface AdminLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

interface SidebarNavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  superAdminOnly?: boolean;
}

const ADMIN_NAV_ITEMS: SidebarNavItem[] = [
  { label: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Desk Management', path: '/admin/desks', icon: Layers },
  { label: 'User Management', path: '/admin/users', icon: Users },
  { label: 'Groups & Teams', path: '/admin/groups', icon: Users },
  { label: 'Membership Management', path: '/admin/memberships', icon: UserCheck },
  { label: 'Platform Analytics', path: '/admin/analytics', icon: BarChart3 },
  { label: 'Announcements', path: '/admin/announcements', icon: Megaphone },
  { label: 'Activity Logs', path: '/admin/activity', icon: ClipboardList },
  { label: 'Admin Account Management', path: '/admin/accounts', icon: ShieldCheck, superAdminOnly: true }
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({ title, subtitle, children }) => {
  const { currentUser, verifiedAdminTier, logout } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsError, setNotificationsError] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const isSuperAdmin = verifiedAdminTier === 'super_admin';
  const roleLabel = isSuperAdmin ? 'Super Admin' : 'Regular Admin';
  const displayName = resolveUserDisplayName(currentUser, 'Administrator');
  const initials = getDisplayNameInitials(displayName, 'AD');

  const visibleNavItems = ADMIN_NAV_ITEMS.filter(item => !item.superAdminOnly || isSuperAdmin);

  useEffect(() => {
    const unsub = adminDashboardService.subscribeToAdminNotifications(
      data => {
        setNotifications(data.items);
        setUnreadCount(data.unreadCount);
        setNotificationsError(false);
      },
      () => {
        setNotificationsError(true);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    setMobileDrawerOpen(false);
    setNotificationsOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      navigate('/login/admin', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const renderNavLinks = () => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Admin navigation">
      {visibleNavItems.map(item => {
        const Icon = item.icon;
        const isActive =
          location.pathname === item.path ||
          (item.path !== '/admin/dashboard' && location.pathname.startsWith(`${item.path}/`));

        return (
          <Link
            key={item.path}
            to={item.path}
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition-colors ${
              isActive
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-[#14264B]'
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F6F7FB] text-slate-900 font-['Plus_Jakarta_Sans',sans-serif] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="px-5 py-4 border-b border-slate-100">
          <Link to="/admin/dashboard" className="block" aria-label="Sync Desk Admin Home">
            <img src="/sd.webp" alt="Sync Desk" width={1578} height={344} decoding="async" className="h-7 w-auto object-contain" />
          </Link>
          <div className="mt-3 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Admin Control</span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                isSuperAdmin
                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/70'
                  : 'bg-blue-50 text-[#2563EB] border border-blue-200/70'
              }`}
            >
              {roleLabel}
            </span>
          </div>
        </div>

        {renderNavLinks()}

        <div className="p-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-60"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{signingOut ? 'Signing out...' : 'Logout'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 shadow-xl flex flex-col z-10">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <Link to="/admin/dashboard" onClick={() => setMobileDrawerOpen(false)} aria-label="Sync Desk Admin Home">
                <img src="/sd.webp" alt="Sync Desk" width={1578} height={344} decoding="async" className="h-7 w-auto object-contain" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 truncate">{displayName}</span>
              <span className="font-bold text-[#2563EB] shrink-0">{roleLabel}</span>
            </div>

            {renderNavLinks()}

            <div className="p-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleLogout}
                disabled={signingOut}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-60"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>{signingOut ? 'Signing out...' : 'Logout'}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Institutional Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-extrabold text-[#14264B] tracking-tight truncate">
                  {title}
                </h1>
                <p className="text-xs text-slate-500 font-medium truncate">{subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <div className="hidden xl:block text-right pr-2 border-r border-slate-200">
                <p className="text-xs font-bold text-[#14264B]">Welcome, {displayName}</p>
                <p className="text-[11px] text-slate-500 font-medium">Saveetha Engineering College</p>
              </div>

              <span
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  isSuperAdmin
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-blue-50 text-[#2563EB] border-blue-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{roleLabel}</span>
              </span>

              {/* Notifications Entry Point */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen(prev => !prev);
                    setProfileMenuOpen(false);
                  }}
                  aria-label="Notifications"
                  className="relative p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-lg p-4 z-40">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <h3 className="text-sm font-bold text-[#14264B]">Notifications</h3>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {notificationsError ? 'Unavailable' : `${unreadCount} unread`}
                      </span>
                    </div>

                    <div className="mt-3 space-y-2 max-h-64 overflow-y-auto">
                      {notificationsError ? (
                        <p className="text-xs text-rose-600 py-3 text-center">
                          Unable to load live notifications.
                        </p>
                      ) : notifications.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">
                          No system notifications right now.
                        </p>
                      ) : (
                        notifications.map(item => (
                          <div
                            key={item.id}
                            className={`p-3 rounded-xl border text-xs ${
                              item.read
                                ? 'bg-white border-slate-100 text-slate-600'
                                : 'bg-blue-50/50 border-blue-100 text-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#14264B] truncate">{item.title}</span>
                              <span className="text-[10px] text-slate-400 shrink-0">{item.timestamp}</span>
                            </div>
                            {item.message && <p className="mt-1 text-slate-600 line-clamp-2">{item.message}</p>}
                          </div>
                        ))
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        navigate('/admin/announcements');
                      }}
                      className="w-full mt-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold transition-colors cursor-pointer"
                    >
                      Open Announcements Module
                    </button>
                  </div>
                )}
              </div>

              {/* Account / Profile Menu */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(prev => !prev);
                    setNotificationsOpen(false);
                  }}
                  className="flex items-center gap-2 p-1.5 pr-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200/70 transition-colors cursor-pointer"
                >
                  {currentUser.avatar ? (
                    <img
                      src={optimizeCloudinaryImageUrl(currentUser.avatar)}
                      alt={displayName}
                      decoding="async"
                      className="w-8 h-8 rounded-lg object-cover border border-white"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center">
                      {initials}
                    </div>
                  )}
                  <div className="hidden md:block text-left">
                    <div className="text-xs font-bold text-[#14264B] leading-tight max-w-[130px] truncate">
                      {displayName}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500">{roleLabel}</div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl border border-slate-200 shadow-lg p-3 z-40">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 mb-2">
                      <p className="text-sm font-bold text-[#14264B] truncate">{displayName}</p>
                      <p className="text-xs text-slate-500 truncate">{currentUser.email || 'Authorized Admin'}</p>
                      <span className="inline-block mt-2 px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] text-[10px] font-bold uppercase tracking-wider">
                        {roleLabel}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigate('/admin/dashboard');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                    >
                      <LayoutDashboard className="w-4 h-4 text-slate-500" />
                      <span>Admin Dashboard</span>
                    </button>

                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigate('/admin/accounts');
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 text-indigo-600" />
                        <span>Admin Account Management</span>
                      </button>
                    )}

                    <div className="border-t border-slate-100 mt-2 pt-2">
                      <button
                        type="button"
                        onClick={handleLogout}
                        disabled={signingOut}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Main Workspace Container */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {location.pathname !== '/admin/dashboard' && (
            <div className="mb-4">
              <BackButton fallbackPath="/admin/dashboard" />
            </div>
          )}
          {children}
        </main>

        {/* Subtle Institutional Footer */}
        <footer className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 border-t border-slate-200/70 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>Sync Desk • Saveetha Engineering College • AICTE IDEA Lab</span>
          <span>Admin Control Center • {roleLabel}</span>
        </footer>
      </div>
    </div>
  );
};
