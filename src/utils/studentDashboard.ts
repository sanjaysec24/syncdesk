import { ActivityLogItem, GroupTeam, NotificationItem, User } from '../types';
import { hasSavedStudentTimetable, StudentTimetableRecord } from './onboardingProgress';

export interface StudentDashboardOverview {
  myDesksCount: number;
  deskMembersCount: number;
  pendingRequestsCount: number;
  isTimetableReady: boolean;
  timetableStatusLabel: 'Ready' | 'Draft' | 'Pending';
}

export type StudentActivityIconType = 'desk' | 'timetable' | 'profile' | 'notification';

export interface StudentRecentActivityItem {
  id: string;
  title: string;
  formattedTime: string;
  sortTimeMs: number;
  iconType: StudentActivityIconType;
  linkTo?: string;
}

export function computeStudentDashboardOverview(params: {
  myDesks: GroupTeam[];
  pendingCount: number;
  currentUser: Partial<User>;
  timetableRecord?: StudentTimetableRecord | null;
}): StudentDashboardOverview {
  const { myDesks, pendingCount, currentUser, timetableRecord } = params;
  const myDesksCount = myDesks.length;
  const deskMembersCount = myDesks.reduce(
    (sum, desk) => sum + (typeof desk.membersCount === 'number' && Number.isFinite(desk.membersCount) ? desk.membersCount : 0),
    0
  );
  const pendingRequestsCount = Math.max(0, pendingCount);

  const isTimetableReady = hasSavedStudentTimetable(currentUser, timetableRecord);
  const rawStatus = String(timetableRecord?.status || currentUser.timetableStatus || '').toUpperCase();
  const timetableStatusLabel: 'Ready' | 'Draft' | 'Pending' = isTimetableReady
    ? 'Ready'
    : rawStatus === 'DRAFT'
    ? 'Draft'
    : 'Pending';

  return {
    myDesksCount,
    deskMembersCount,
    pendingRequestsCount,
    isTimetableReady,
    timetableStatusLabel
  };
}

export function formatActivityDateTime(rawTimestamp?: string | null): string {
  const value = (rawTimestamp || '').trim();
  if (!value) return 'Recently';

  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    return value;
  }

  const date = new Date(parsed);
  try {
    const datePart = new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(date);
    const timePart = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(date);
    return `${datePart}, ${timePart}`;
  } catch {
    return value;
  }
}

function resolveActivityLogIcon(category: ActivityLogItem['category'], action: string): StudentActivityIconType {
  const lower = `${category} ${action}`.toLowerCase();
  if (lower.includes('timetable')) return 'timetable';
  if (lower.includes('profile')) return 'profile';
  if (lower.includes('desk') || lower.includes('group') || lower.includes('member')) return 'desk';
  return 'notification';
}

function resolveActivityLogLink(category: ActivityLogItem['category']): string {
  switch (category) {
    case 'timetable':
      return '/student/timetable';
    case 'profile':
      return '/student/profile';
    case 'group':
      return '/groups';
    default:
      return '/activity';
  }
}

export function buildStudentRecentActivities(params: {
  studentUid: string;
  myDesks: GroupTeam[];
  joinedAtByDeskId?: Record<string, string>;
  timetableRecord?: StudentTimetableRecord | null;
  activityLogs: ActivityLogItem[];
  notifications: NotificationItem[];
  maxItems?: number;
}): StudentRecentActivityItem[] {
  const {
    studentUid,
    myDesks,
    joinedAtByDeskId = {},
    timetableRecord,
    activityLogs,
    notifications,
    maxItems = 4
  } = params;

  if (!studentUid) return [];

  const candidates: StudentRecentActivityItem[] = [];

  // 1. Joined Desk events derived directly from active membership timestamps
  myDesks.forEach(desk => {
    const joinedAt = joinedAtByDeskId[desk.id];
    if (!joinedAt) return;
    const ms = Date.parse(joinedAt);
    candidates.push({
      id: `desk-join-${desk.id}`,
      title: `Joined ${desk.name}`,
      formattedTime: formatActivityDateTime(joinedAt),
      sortTimeMs: Number.isNaN(ms) ? 0 : ms,
      iconType: 'desk',
      linkTo: `/desk/${desk.id}`
    });
  });

  // 2. Timetable update event derived directly from /timetables/{uid}
  if (timetableRecord?.updatedAt) {
    const ms = Date.parse(timetableRecord.updatedAt);
    const statusUpper = String(timetableRecord.status || '').toUpperCase();
    candidates.push({
      id: `timetable-update-${timetableRecord.updatedAt}`,
      title: statusUpper === 'DRAFT' ? 'Timetable Draft Saved' : 'Timetable Updated',
      formattedTime: formatActivityDateTime(timetableRecord.updatedAt),
      sortTimeMs: Number.isNaN(ms) ? 0 : ms,
      iconType: 'timetable',
      linkTo: '/student/timetable'
    });
  }

  // 3. Personal notifications addressed specifically to this student
  notifications.forEach(notif => {
    if (notif.recipientUid !== studentUid) return;
    const rawTime = notif.timestamp || '';
    const ms = Date.parse(rawTime);
    const iconType: StudentActivityIconType =
      notif.type === 'timetable'
        ? 'timetable'
        : notif.type === 'group'
        ? 'desk'
        : 'notification';

    candidates.push({
      id: `notif-${notif.id}`,
      title: notif.title || notif.message,
      formattedTime: formatActivityDateTime(rawTime),
      sortTimeMs: Number.isNaN(ms) ? 0 : ms,
      iconType,
      linkTo: notif.linkTo || '/notifications'
    });
  });

  // 4. Activity log entries triggered by this student
  activityLogs.forEach(log => {
    if (log.actorUid !== studentUid) return;
    const ms = Date.parse(log.timestamp || '');
    const title = log.target ? `${log.action} ${log.target}` : log.action;
    candidates.push({
      id: `log-${log.id}`,
      title,
      formattedTime: formatActivityDateTime(log.timestamp),
      sortTimeMs: Number.isNaN(ms) ? 0 : ms,
      iconType: resolveActivityLogIcon(log.category, log.action),
      linkTo: resolveActivityLogLink(log.category)
    });
  });

  // Sort newest first and deduplicate identical titles with very close timestamps
  candidates.sort((a, b) => b.sortTimeMs - a.sortTimeMs);

  const deduped: StudentRecentActivityItem[] = [];
  const seenKeys = new Set<string>();
  for (const item of candidates) {
    const normalizedTitle = item.title.trim().toLowerCase();
    if (seenKeys.has(normalizedTitle)) continue;
    seenKeys.add(normalizedTitle);
    deduped.push(item);
    if (deduped.length >= maxItems) break;
  }

  return deduped;
}
