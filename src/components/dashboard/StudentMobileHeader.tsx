import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Bell, Calendar, LogOut, User } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { auth } from '../../lib/firebase';
import { InstitutionalLogos } from '../branding/InstitutionalLogos';
import { UserAvatar } from '../common/UserAvatar';
import { resolveUserDisplayName } from '../../utils/userDisplayName';

export const StudentMobileHeader: React.FC = () => {
  const { currentUser, notifications, logout } = useApp();
  const navigate = useNavigate();

  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const studentUid = auth.currentUser?.uid || currentUser.id;
  const displayName = resolveUserDisplayName(currentUser, 'Student');

  const unreadCount = useMemo(
    () =>
      notifications.filter(
        item => !item.read && (!item.recipientUid || item.recipientUid === studentUid)
      ).length,
    [notifications, studentUid]
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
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

  const handleSignOut = async () => {
    setShowProfileMenu(false);
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <header className="md:hidden sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] font-['Plus_Jakarta_Sans',sans-serif]">
      <div className="px-3 h-14 flex items-center justify-between gap-2">
        {/* Left: Sync Desk, SEC & AICTE Idea Lab Logos */}
        <NavLink
          to="/student/dashboard"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex items-center min-w-0 shrink focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg"
          aria-label="Sync Desk Home"
        >
          <InstitutionalLogos compact />
        </NavLink>

        {/* Right: Notifications & Student Avatar */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/notifications')}
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
            className="w-9 h-9 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-700 relative transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white"
              />
            )}
          </button>

          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setShowProfileMenu(prev => !prev)}
              aria-label="Open student profile menu"
              aria-expanded={showProfileMenu}
              className="w-9 h-9 rounded-full overflow-hidden border border-slate-200/90 hover:border-blue-300 transition-colors cursor-pointer flex items-center justify-center bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <UserAvatar
                src={currentUser.avatar}
                name={displayName}
                className="w-9 h-9"
                iconClassName="w-4 h-4"
                roundedClassName="rounded-full"
              />
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-2.5 z-50">
                <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/70 mb-2 space-y-0.5">
                  <div className="font-bold text-slate-900 text-xs truncate">{displayName}</div>
                  {currentUser.email && (
                    <div className="text-[11px] text-slate-500 truncate">{currentUser.email}</div>
                  )}
                  <div className="text-[11px] text-slate-600 font-medium pt-0.5 truncate">
                    {currentUser.regNumber ? `${currentUser.regNumber} · ` : ''}
                    {currentUser.department || 'Student'}
                  </div>
                </div>

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      navigate('/student/profile');
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <User className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                    <span>My Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      navigate('/student/timetable');
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <Calendar className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                    <span>My Timetable</span>
                  </button>
                </div>

                <div className="border-t border-slate-100 mt-2 pt-2">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-rose-500" aria-hidden="true" />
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
