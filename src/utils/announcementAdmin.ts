import { AnnouncementItem } from '../services/announcementService';
import { Role } from '../types';
import { assertNoUndefinedDeep, stripUndefinedDeep, toTimestampMillis } from './membershipAdmin';

export const buildAnnouncementCreatePayload = (
  payload: Omit<AnnouncementItem, 'id' | 'createdAt' | 'updatedAt' | 'authorName' | 'authorUid' | 'publishedAt'>,
  docId: string,
  actorName: string,
  actorUid: string,
  nowIso: string
): AnnouncementItem => {
  const title = (payload.title || '').trim();
  const description = (payload.description || '').trim();
  if (!title) throw new Error('Announcement title is required.');
  if (!description) throw new Error('Announcement description is required.');

  const item = stripUndefinedDeep({
    id: docId,
    title,
    description,
    category: payload.category,
    priority: payload.priority,
    targetAudience: payload.targetAudience,
    status: payload.status,
    authorName: actorName.trim() || 'Administrator',
    authorUid: actorUid || 'admin',
    createdAt: nowIso,
    updatedAt: nowIso,
    ...(payload.status === 'published' ? { publishedAt: nowIso } : {})
  }) as AnnouncementItem;

  assertNoUndefinedDeep(item, 'announcements.create');
  return item;
};

export const buildAnnouncementUpdatePayload = (
  payload: Partial<AnnouncementItem>,
  nowIso: string
): Record<string, any> => {
  const cleaned = stripUndefinedDeep({
    ...payload,
    ...(typeof payload.title === 'string' ? { title: payload.title.trim() } : {}),
    ...(typeof payload.description === 'string' ? { description: payload.description.trim() } : {}),
    updatedAt: nowIso,
    ...(payload.status === 'published' ? { publishedAt: nowIso } : {})
  });

  delete (cleaned as Record<string, any>).id;
  assertNoUndefinedDeep(cleaned, 'announcements.update');
  return cleaned;
};

export const filterVisibleAnnouncementsForRole = (
  items: AnnouncementItem[],
  role: Role
): AnnouncementItem[] => {
  return items
    .filter(item => {
      if (item.status !== 'published') return false;
      if (item.targetAudience === 'all') return true;
      if (role === 'student' && item.targetAudience === 'students') return true;
      if (role === 'faculty' && item.targetAudience === 'faculty') return true;
      return false;
    })
    .sort((a, b) => {
      const aUrgent = a.priority === 'urgent' ? 1 : 0;
      const bUrgent = b.priority === 'urgent' ? 1 : 0;
      if (aUrgent !== bUrgent) return bUrgent - aUrgent;
      const aTime = toTimestampMillis(a.publishedAt || a.updatedAt || a.createdAt);
      const bTime = toTimestampMillis(b.publishedAt || b.updatedAt || b.createdAt);
      return bTime - aTime;
    });
};
