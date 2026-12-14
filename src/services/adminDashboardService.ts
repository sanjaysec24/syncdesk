import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ActivityLogItem, GroupTeam, NotificationItem, Role } from '../types';
import { isActiveOfficialDesk } from './deskService';
import { isValidSnapshotDisplayName, sanitizeFullNameInput } from '../utils/userDisplayName';

export interface UserRoleCounts {
  totalStudents: number;
  totalFaculty: number;
}

export interface PendingMembershipAlerts {
  studentPending: number;
  facultyPending: number;
  totalPending: number;
}

export interface AdminNotificationsSnapshot {
  items: NotificationItem[];
  unreadCount: number;
}

const toMillis = (value: unknown): number => {
  if (!value) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as any).toMillis === 'function') {
    try {
      return Number((value as any).toMillis()) || 0;
    } catch {
      return 0;
    }
  }
  return 0;
};

const formatDisplayTimestamp = (rawCreatedAt: unknown, rawTimestamp: unknown): string => {
  const ms = toMillis(rawCreatedAt) || toMillis(rawTimestamp);
  if (ms > 0) {
    return new Date(ms).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
  if (typeof rawTimestamp === 'string' && rawTimestamp.trim()) {
    return rawTimestamp.trim();
  }
  return 'Timestamp unavailable';
};

export const adminDashboardService = {
  subscribeToUserRoleCounts(
    onData: (counts: UserRoleCounts) => void,
    onError: (error: Error) => void
  ): () => void {
    return onSnapshot(
      collection(db, 'users'),
      snapshot => {
        let totalStudents = 0;
        let totalFaculty = 0;

        snapshot.docs.forEach(d => {
          const role = d.data()?.role;
          if (role === 'student') {
            totalStudents += 1;
          } else if (role === 'faculty') {
            totalFaculty += 1;
          }
        });

        onData({ totalStudents, totalFaculty });
      },
      err => {
        console.warn('[AdminDashboard] Failed to subscribe to /users counts:', err);
        onError(err);
      }
    );
  },

  subscribeToPendingMembershipAlerts(
    onData: (alerts: PendingMembershipAlerts) => void,
    onError: (error: Error) => void
  ): () => void {
    let desksReady = false;
    let membersReady = false;
    let usersReady = false;

    let activeDeskIds = new Set<string>();
    let deskPendingRequests: Array<{ deskId: string; uid: string }> = [];
    let memberDocs: Array<{ deskId: string; uid: string; role?: Role; status?: unknown }> = [];
    let userDocs: Array<{
      uid: string;
      role?: Role;
      pendingDeskRequestIds: string[];
      rejectedDeskRequestIds: string[];
      pendingMembershipRequests?: Record<string, any>;
    }> = [];

    const recomputeAndEmit = () => {
      if (!desksReady || !membersReady || !usersReady) return;

      const roleByUid = new Map<string, Role>();
      userDocs.forEach(u => {
        if (u.role === 'student' || u.role === 'faculty' || u.role === 'admin') {
          roleByUid.set(u.uid, u.role);
        }
      });

      const activePairs = new Set<string>();
      const rejectedPairs = new Set<string>();
      const pendingByPair = new Map<string, { deskId: string; uid: string; role?: Role }>();

      memberDocs.forEach(m => {
        if (!m.deskId || !m.uid) return;
        const pairKey = `${m.deskId}::${m.uid}`;
        if (m.status === 'pending') {
          pendingByPair.set(pairKey, {
            deskId: m.deskId,
            uid: m.uid,
            role: m.role || roleByUid.get(m.uid)
          });
        } else if (m.status === 'rejected') {
          rejectedPairs.add(pairKey);
        } else {
          activePairs.add(pairKey);
        }
      });

      userDocs.forEach(u => {
        const userRejected = new Set(u.rejectedDeskRequestIds);
        const approvedSet = new Set<string>();
        const reqMap = u.pendingMembershipRequests;

        if (reqMap && typeof reqMap === 'object') {
          Object.entries(reqMap).forEach(([deskId, reqVal]: [string, any]) => {
            if (!deskId || !reqVal || typeof reqVal !== 'object') return;
            const pairKey = `${deskId}::${u.uid}`;
            if (reqVal.status === 'rejected') {
              rejectedPairs.add(pairKey);
            } else if (reqVal.status === 'approved') {
              approvedSet.add(deskId);
            } else if (reqVal.status === 'pending') {
              pendingByPair.set(pairKey, {
                deskId,
                uid: u.uid,
                role: (reqVal.role as Role) || u.role
              });
            }
          });
        }

        u.pendingDeskRequestIds.forEach(deskId => {
          if (!deskId || userRejected.has(deskId) || approvedSet.has(deskId)) return;
          const pairKey = `${deskId}::${u.uid}`;
          if (!pendingByPair.has(pairKey)) {
            pendingByPair.set(pairKey, {
              deskId,
              uid: u.uid,
              role: u.role
            });
          }
        });
      });

      deskPendingRequests.forEach(entry => {
        if (!entry.deskId || !entry.uid) return;
        const pairKey = `${entry.deskId}::${entry.uid}`;
        if (!pendingByPair.has(pairKey)) {
          pendingByPair.set(pairKey, {
            deskId: entry.deskId,
            uid: entry.uid,
            role: roleByUid.get(entry.uid)
          });
        }
      });

      let studentPending = 0;
      let facultyPending = 0;

      pendingByPair.forEach((item, pairKey) => {
        if (!activeDeskIds.has(item.deskId)) return;
        if (activePairs.has(pairKey) || rejectedPairs.has(pairKey)) return;

        const resolvedRole = item.role || roleByUid.get(item.uid);
        if (resolvedRole === 'faculty') {
          facultyPending += 1;
        } else if (resolvedRole === 'student') {
          studentPending += 1;
        }
      });

      onData({
        studentPending,
        facultyPending,
        totalPending: studentPending + facultyPending
      });
    };

    const unsubDesks = onSnapshot(
      collection(db, 'desks'),
      snapshot => {
        const nextActive = new Set<string>();
        const nextPending: Array<{ deskId: string; uid: string }> = [];

        snapshot.docs.forEach(d => {
          const desk = { id: d.id, ...d.data() } as GroupTeam;
          if (!isActiveOfficialDesk(desk)) return;
          nextActive.add(desk.id);
          if (Array.isArray(desk.pendingRequests)) {
            desk.pendingRequests.forEach(uid => {
              if (uid) nextPending.push({ deskId: desk.id, uid: String(uid) });
            });
          }
        });

        activeDeskIds = nextActive;
        deskPendingRequests = nextPending;
        desksReady = true;
        recomputeAndEmit();
      },
      err => {
        console.warn('[AdminDashboard] Failed to subscribe to /desks for pending requests:', err);
        onError(err);
      }
    );

    const unsubMembers = onSnapshot(
      collection(db, 'deskMembers'),
      snapshot => {
        memberDocs = snapshot.docs.map(d => {
          const data = d.data();
          return {
            deskId: String(data?.deskId || ''),
            uid: String(data?.uid || ''),
            role: data?.role as Role | undefined,
            status: data?.status
          };
        });
        membersReady = true;
        recomputeAndEmit();
      },
      err => {
        console.warn('[AdminDashboard] Failed to subscribe to /deskMembers for pending requests:', err);
        onError(err);
      }
    );

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      snapshot => {
        userDocs = snapshot.docs.map(d => {
          const data = d.data();
          return {
            uid: d.id,
            role: data?.role as Role | undefined,
            pendingDeskRequestIds: Array.isArray(data?.pendingDeskRequestIds)
              ? data.pendingDeskRequestIds.map(String)
              : [],
            rejectedDeskRequestIds: Array.isArray(data?.rejectedDeskRequestIds)
              ? data.rejectedDeskRequestIds.map(String)
              : [],
            pendingMembershipRequests:
              data?.pendingMembershipRequests && typeof data.pendingMembershipRequests === 'object'
                ? data.pendingMembershipRequests
                : undefined
          };
        });
        usersReady = true;
        recomputeAndEmit();
      },
      err => {
        console.warn('[AdminDashboard] Failed to subscribe to /users for pending requests:', err);
        onError(err);
      }
    );

    return () => {
      unsubDesks();
      unsubMembers();
      unsubUsers();
    };
  },

  subscribeToRecentAdminActivity(
    onData: (items: ActivityLogItem[]) => void,
    onError: (error: Error) => void,
    maxItems = 8
  ): () => void {
    return onSnapshot(
      collection(db, 'activityLogs'),
      snapshot => {
        const mapped = snapshot.docs
          .map(d => {
            const data = d.data();
            const sortMs = toMillis(data?.createdAt) || toMillis(data?.timestamp);
            const rawCategory = data?.category;
            const category: ActivityLogItem['category'] =
              rawCategory === 'timetable' ||
              rawCategory === 'profile' ||
              rawCategory === 'group' ||
              rawCategory === 'admin' ||
              rawCategory === 'security'
                ? rawCategory
                : 'admin';

            const candidateNames = [data?.userName, data?.adminName, data?.actorName];
            const safeSnapshotName = candidateNames.find(name => isValidSnapshotDisplayName(name));

            return {
              sortMs,
              item: {
                id: d.id,
                actorUid: typeof data?.actorUid === 'string' ? data.actorUid : '',
                userName: safeSnapshotName
                  ? sanitizeFullNameInput(String(safeSnapshotName))
                  : 'Administrator',
                userAvatar: typeof data?.userAvatar === 'string' ? data.userAvatar : '',
                action: (typeof data?.action === 'string' && data.action.trim()) || 'Administrative action',
                target: typeof data?.target === 'string' ? data.target : '',
                timestamp: formatDisplayTimestamp(data?.createdAt, data?.timestamp),
                category
              } satisfies ActivityLogItem
            };
          })
          .sort((a, b) => b.sortMs - a.sortMs)
          .slice(0, maxItems)
          .map(entry => entry.item);

        onData(mapped);
      },
      err => {
        console.warn('[AdminDashboard] Failed to subscribe to /activityLogs:', err);
        onError(err);
      }
    );
  },

  subscribeToAdminNotifications(
    onData: (result: AdminNotificationsSnapshot) => void,
    onError?: (error: Error) => void,
    maxItems = 6
  ): () => void {
    return onSnapshot(
      collection(db, 'notifications'),
      snapshot => {
        const items = snapshot.docs
          .map(d => {
            const data = d.data();
            const sortMs = toMillis(data?.createdAt) || toMillis(data?.timestamp);
            return {
              sortMs,
              item: {
                id: d.id,
                title: (typeof data?.title === 'string' && data.title) || 'System Notification',
                message: (typeof data?.message === 'string' && data.message) || '',
                timestamp: formatDisplayTimestamp(data?.createdAt, data?.timestamp),
                read: Boolean(data?.read),
                type:
                  data?.type === 'alert' ||
                  data?.type === 'timetable' ||
                  data?.type === 'group' ||
                  data?.type === 'message'
                    ? data.type
                    : 'system',
                linkTo: typeof data?.linkTo === 'string' ? data.linkTo : undefined
              } satisfies NotificationItem
            };
          })
          .sort((a, b) => b.sortMs - a.sortMs)
          .map(entry => entry.item);

        onData({
          items: items.slice(0, maxItems),
          unreadCount: items.filter(item => !item.read).length
        });
      },
      err => {
        console.warn('[AdminDashboard] Failed to subscribe to /notifications:', err);
        onError?.(err);
      }
    );
  }
};
