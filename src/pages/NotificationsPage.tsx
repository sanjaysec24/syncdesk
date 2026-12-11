import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { AnnouncementItem, announcementService } from '../services/announcementService';
import { ArrowRight, Bell, Clock, Megaphone } from 'lucide-react';

export const NotificationsPage: React.FC = () => {
  const { currentUser, notifications, markNotificationAsRead } = useApp();
  const navigate = useNavigate();
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  useEffect(() => {
    const unsub = announcementService.subscribeToPublishedAnnouncementsForRole(
      currentUser.role || 'student',
      items => setAnnouncements(items),
      err => console.warn('[NotificationsPage] Announcements load error:', err)
    );
    return () => unsub();
  }, [currentUser.role]);

  const userNotifications = useMemo(
    () => notifications.filter(n => !n.recipientUid || n.recipientUid === currentUser.id),
    [notifications, currentUser.id]
  );

  return (
    <div className="min-h-screen bg-[#f8f7fc] pb-20 md:pb-12">
      <Header />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        <BackButton />
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-100 flex items-center justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-pink-50 text-pink-700 font-bold uppercase tracking-wider text-[10px]">
                System Alerts
              </span>
              <span className="text-xs text-slate-400">Saveetha Engineering College</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900">Notifications Center</h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Stay updated with campus announcements, membership approvals, and workspace updates.
            </p>
          </div>
        </div>

        {announcements.length > 0 && (
          <section className="space-y-3" aria-label="Campus Announcements">
            <div className="flex items-center gap-2 px-1">
              <Megaphone className="w-4 h-4 text-[#2563EB]" />
              <h3 className="text-sm font-extrabold text-[#14264B] uppercase tracking-wider">
                Official Campus Announcements
              </h3>
            </div>
            <div className="space-y-3">
              {announcements.map(item => (
                <article
                  key={item.id}
                  className={`p-5 rounded-3xl border bg-white space-y-2 ${
                    item.priority === 'urgent' ? 'border-rose-200' : 'border-slate-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          item.priority === 'urgent'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-blue-50 text-[#2563EB]'
                        }`}
                      >
                        {item.priority === 'urgent' ? 'Urgent' : item.category}
                      </span>
                      <h4 className="font-bold text-sm sm:text-base text-slate-900">{item.title}</h4>
                    </div>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3" />
                      {new Date(item.publishedAt || item.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.description}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3" aria-label="Activity Notifications">
          {userNotifications.length === 0 ? (
            <div className="p-8 rounded-3xl border border-slate-100 bg-white text-center space-y-2">
              <Bell className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No personal notifications yet</p>
              <p className="text-xs text-slate-500">Alerts about desk memberships and workspace updates will appear here.</p>
            </div>
          ) : (
            userNotifications.map(n => (
              <div
                key={n.id}
                onClick={() => {
                  markNotificationAsRead(n.id);
                  if (n.linkTo) navigate(n.linkTo);
                }}
                className={`p-6 rounded-3xl border transition-all cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                  n.read
                    ? 'bg-white border-slate-100 text-slate-600'
                    : 'bg-indigo-50/40 border-indigo-200 text-slate-900 shadow-sm'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${n.read ? 'bg-slate-300' : 'bg-pink-500 animate-pulse'}`}></span>
                    <h4 className="font-bold text-sm sm:text-base text-slate-900">{n.title}</h4>
                    <span className="text-[10px] text-slate-400">{n.timestamp}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{n.message}</p>
                </div>

                {n.linkTo && (
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 shrink-0">
                    <span>View Details</span>
                    <ArrowRight className="w-4 h-4" />
                  </div>
                )}
              </div>
            ))
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
};
