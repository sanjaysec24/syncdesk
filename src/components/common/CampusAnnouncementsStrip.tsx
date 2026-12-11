import React, { useEffect, useState } from 'react';
import { Clock, Megaphone } from 'lucide-react';
import { AnnouncementItem, announcementService } from '../../services/announcementService';
import { Role } from '../../types';

interface CampusAnnouncementsStripProps {
  role: Role;
  maxItems?: number;
}

export const CampusAnnouncementsStrip: React.FC<CampusAnnouncementsStripProps> = ({
  role,
  maxItems = 3
}) => {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  useEffect(() => {
    const unsub = announcementService.subscribeToPublishedAnnouncementsForRole(
      role,
      items => setAnnouncements(items),
      err => console.warn('[CampusAnnouncementsStrip] Subscription error:', err)
    );
    return () => unsub();
  }, [role]);

  if (announcements.length === 0) return null;

  const visible = announcements.slice(0, maxItems);

  return (
    <section aria-label="Campus Announcements" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#14264B] tracking-tight">
            Campus Announcements
          </h2>
        </div>
        <span className="text-xs font-semibold text-slate-500 tabular-nums">
          {announcements.length} {announcements.length === 1 ? 'Notice' : 'Notices'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {visible.map(item => (
          <article
            key={item.id}
            className={`bg-white rounded-2xl border p-4 sm:p-5 space-y-2 ${
              item.priority === 'urgent' ? 'border-rose-200 bg-rose-50/20' : 'border-slate-200/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                  item.priority === 'urgent'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-blue-50 text-[#2563EB]'
                }`}
              >
                {item.priority === 'urgent' ? 'Urgent' : item.category}
              </span>
              <span className="text-[11px] text-slate-400 flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3" />
                {new Date(item.publishedAt || item.createdAt).toLocaleDateString()}
              </span>
            </div>

            <h3 className="text-sm font-extrabold text-[#14264B] line-clamp-1">{item.title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">{item.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
};
