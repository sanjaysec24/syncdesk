import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { User, Role, AdminTier, DayTimetable, GroupTeam, NotificationItem, ActivityLogItem, ChatMessage } from '../types';
import { authService, userService, onboardingService, groupService, notificationService, chatService, timetableService } from '../services';
import { adminAuthService } from '../services/adminAuthService';
import { presenceService } from '../services/presenceService';
import { auth, db } from '../lib/firebase';
import { collection, onSnapshot, addDoc } from 'firebase/firestore';
import { isUserAccountDeactivated } from '../utils/adminGovernance';
import {
  resolveNameByUid,
  resolveUserDisplayName,
  sanitizeFullNameInput
} from '../utils/userDisplayName';
import { userDirectoryCache } from '../services/userDirectoryCache';
import {
  clearAllFeaturedPopupDismissedInSession,
  clearFeaturedPopupDismissedInSession,
  isFeaturedPopupDismissedInSession,
  markFeaturedPopupDismissedInSession
} from '../utils/featuredDeskRecommendations';

interface UpdateProfileOptions {
  throwOnError?: boolean;
  preserveProfileCompleted?: boolean;
}

interface AppContextType {
  currentUser: User;
  setCurrentUser: (user: User) => void;
  switchRole: (role: Role) => void;
  loadingAuth: boolean;
  authProfileError: string | null;
  retryLoadProfile: () => Promise<void>;
  refreshCurrentUser: () => Promise<User | null>;
  isAuthenticated: boolean;
  verifiedAdminTier: AdminTier | null;
  login: (username: string, pass: string, role?: Role) => Promise<User | null>;
  register: (username: string, email: string, pass: string, name: string, role: Role, extraFields?: Partial<User>) => Promise<void>;
  logout: () => Promise<void>;
  users: User[];
  timetable: DayTimetable;
  updateTimetable: (newTimetable: DayTimetable) => void;
  groups: GroupTeam[];
  addGroup: (group: GroupTeam) => void;
  notifications: NotificationItem[];
  markNotificationAsRead: (id: string) => void;
  activityLogs: ActivityLogItem[];
  addActivityLog: (action: string, target: string, category: ActivityLogItem['category']) => void;
  chatMessages: ChatMessage[];
  sendChatMessage: (
    content: string,
    channelId?: string,
    attachment?: {
      imageUrl?: string;
      imagePublicId?: string;
      deskId?: string;
      channelType?: ChatMessage['channelType'];
    }
  ) => Promise<void>;
  updateUserProfile: (updatedFields: Partial<User>, options?: UpdateProfileOptions) => Promise<void>;
  activeChannel: string;
  setActiveChannel: (channel: string) => void;
  canShowFeaturedDeskPopup: (uid: string) => boolean;
  markFeaturedDeskPopupShown: (uid: string) => void;
  dismissFeaturedDeskPopup: (uid: string) => void;
}

const UNAUTHENTICATED_USER: User = {
  id: '',
  fullName: '',
  name: '',
  email: '',
  role: 'student',
  avatar: '',
  department: '',
  status: 'offline',
  timetableSubmitted: false,
  profileCompleted: false
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User>(UNAUTHENTICATED_USER);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);
  const [authProfileError, setAuthProfileError] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [verifiedAdminTier, setVerifiedAdminTier] = useState<AdminTier | null>(null);
  const authFlowInProgressRef = useRef<boolean>(false);
  const authEpochRef = useRef<number>(0);
  const shownFeaturedPopupKeysRef = useRef<Set<string>>(new Set());

  // Genuine Firestore states
  const [users, setUsers] = useState<User[]>([]);
  const [timetable, setTimetable] = useState<DayTimetable>({});
  const [groups, setGroups] = useState<GroupTeam[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [activeChannel, setActiveChannel] = useState<string>('general');

  const hydrateFromFirebaseUid = useCallback(async (uid: string): Promise<User | null> => {
    setAuthProfileError(null);

    await authService.waitForPendingRegistration(uid);

    const firebaseUser = auth.currentUser;
    if (firebaseUser && firebaseUser.uid === uid) {
      const adminSession = await adminAuthService.tryVerifyAdminSession(firebaseUser);
      if (adminSession) {
        setVerifiedAdminTier(adminSession.tier);
        setCurrentUser(adminSession.user);
        setIsAuthenticated(true);
        return adminSession.user;
      }
      if (!firebaseUser.emailVerified) {
        await firebaseUser.reload().catch(() => {});
      }
    }

    setVerifiedAdminTier(null);

    const strictProfile = await userService.getUserProfileStrict(uid);
    if (!strictProfile) {
      throw new Error('Unable to load your saved account profile from the server. Please retry or sign in again.');
    }

    if (isUserAccountDeactivated(strictProfile)) {
      await authService.logout().catch(() => {});
      throw new Error(
        'Your account has been deactivated by an administrator. Contact your department coordinator or administrator.'
      );
    }

    const safeProfile: User =
      strictProfile.role === 'admin' ? { ...strictProfile, role: 'student', adminTier: undefined } : strictProfile;

    const resolved = await onboardingService.syncAndResolveUserOnboarding(uid, safeProfile);
    userDirectoryCache.seedProfiles([resolved.user]);
    setCurrentUser(resolved.user);
    setIsAuthenticated(true);
    return resolved.user;
  }, []);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChange(async (firebaseUser) => {
      if (authFlowInProgressRef.current) {
        return;
      }

      setLoadingAuth(true);
      setAuthProfileError(null);
      if (firebaseUser) {
        setIsAuthenticated(true);
        try {
          await hydrateFromFirebaseUid(firebaseUser.uid);
        } catch (err: any) {
          console.error('Error loading Firestore profile:', err);
          setVerifiedAdminTier(null);
          setAuthProfileError(err?.message || 'Unable to load your saved account progress from the server.');
        }
      } else {
        setIsAuthenticated(false);
        setVerifiedAdminTier(null);
        setCurrentUser(UNAUTHENTICATED_USER);
        setGroups([]);
        setNotifications([]);
        setActivityLogs([]);
        setChatMessages([]);
        setUsers([]);
      }
      setLoadingAuth(false);
    });

    return () => unsubscribe();
  }, [hydrateFromFirebaseUid]);

  // Active-user presence heartbeat (5-minute server-readable window keyed by authenticated UID)
  useEffect(() => {
    const activeUid = auth.currentUser?.uid;
    if (!isAuthenticated || !activeUid || !currentUser?.role) return;
    return presenceService.startHeartbeat(activeUid, currentUser.role);
  }, [isAuthenticated, currentUser?.id, currentUser?.role]);

  // Real-time global Groups subscription (verified Admins only; student/faculty views subscribe per-Desk)
  useEffect(() => {
    if (!isAuthenticated || !verifiedAdminTier) {
      setGroups([]);
      return;
    }
    const unsub = groupService.subscribeToGroups(
      list => setGroups(list),
      err => console.warn('Real-time groups subscription warning:', err)
    );
    return () => unsub();
  }, [isAuthenticated, verifiedAdminTier]);

  // Real-time Notifications subscription
  useEffect(() => {
    if (!isAuthenticated) return;
    const unsub = notificationService.subscribeToNotifications(
      list => setNotifications(list),
      err => console.warn('Real-time notifications subscription warning:', err)
    );
    return () => unsub();
  }, [isAuthenticated]);

  // Real-time Chat Messages subscription for activeChannel
  useEffect(() => {
    if (!isAuthenticated) return;
    const unsub = chatService.subscribeToMessages(
      activeChannel,
      msgs => setChatMessages(msgs),
      err => console.warn('Real-time chat messages subscription warning:', err)
    );
    return () => unsub();
  }, [isAuthenticated, activeChannel]);

  // Real-time Activity Logs subscription
  useEffect(() => {
    if (!isAuthenticated) return;
    const unsub = onSnapshot(
      collection(db, 'activityLogs'),
      snapshot => {
        const cachedMap = userDirectoryCache.getSnapshotMap();
        const list = snapshot.docs.map(d => {
          const data = d.data();
          const actorUid = typeof data.actorUid === 'string' ? data.actorUid : '';
          return {
            id: d.id,
            actorUid,
            userName: resolveNameByUid(actorUid, cachedMap, data.userName, 'User'),
            userAvatar: data.userAvatar || '',
            action: data.action || 'Activity',
            target: data.target || '',
            timestamp: data.timestamp || new Date().toISOString(),
            category: data.category || 'admin'
          } as ActivityLogItem;
        }).sort((a, b) => Date.parse(b.timestamp || '') - Date.parse(a.timestamp || ''));
        setActivityLogs(list);
      },
      err => {
        console.warn('Real-time activity logs subscription warning:', err);
      }
    );
    return () => unsub();
  }, [isAuthenticated]);

  // Load user's genuine timetable
  useEffect(() => {
    if (!currentUser.id || !isAuthenticated) return;
    let active = true;
    timetableService.getTimetable(currentUser.id).then(t => {
      if (active && t) {
        setTimetable(t);
      }
    });
    return () => {
      active = false;
    };
  }, [currentUser.id, isAuthenticated]);

  // Load genuine users list
  useEffect(() => {
    if (!isAuthenticated) {
      setUsers([]);
      return;
    }
    if (verifiedAdminTier) {
      const unsub = onSnapshot(
        collection(db, 'users'),
        snapshot => {
          const list = snapshot.docs.map(d => ({ ...d.data(), id: d.id } as User));
          userDirectoryCache.seedProfiles(list);
          setUsers(list);
        },
        err => {
          console.warn('Admin users list subscription warning:', err);
        }
      );
      return () => unsub();
    } else {
      if (currentUser.id) {
        userDirectoryCache.seedProfiles([currentUser]);
        setUsers([currentUser]);
      }
    }
  }, [isAuthenticated, verifiedAdminTier, currentUser]);

  const retryLoadProfile = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setLoadingAuth(true);
    try {
      await hydrateFromFirebaseUid(uid);
    } catch (err: any) {
      setAuthProfileError(err?.message || 'Unable to load your saved account progress from the server.');
    } finally {
      setLoadingAuth(false);
    }
  };

  const refreshCurrentUser = useCallback(async (): Promise<User | null> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;
    try {
      return await hydrateFromFirebaseUid(uid);
    } catch (err: any) {
      console.error('Failed to refresh user state:', err);
      throw err;
    }
  }, [hydrateFromFirebaseUid]);

  const switchRole = (role: Role) => {
    setVerifiedAdminTier(null);
    const targetUser = users.find(u => u.role === role);
    if (targetUser) {
      setCurrentUser(targetUser);
    }
  };

  const canShowFeaturedDeskPopup = useCallback((uid: string): boolean => {
    if (!uid) return false;
    const key = `${uid}:${authEpochRef.current}`;
    if (shownFeaturedPopupKeysRef.current.has(key)) return false;
    if (isFeaturedPopupDismissedInSession(uid)) return false;
    return true;
  }, []);

  const markFeaturedDeskPopupShown = useCallback((uid: string): void => {
    if (!uid) return;
    const key = `${uid}:${authEpochRef.current}`;
    shownFeaturedPopupKeysRef.current.add(key);
  }, []);

  const dismissFeaturedDeskPopup = useCallback((uid: string): void => {
    if (!uid) return;
    const key = `${uid}:${authEpochRef.current}`;
    shownFeaturedPopupKeysRef.current.add(key);
    markFeaturedPopupDismissedInSession(uid);
  }, []);

  const login = async (username: string, pass: string, role?: Role): Promise<User | null> => {
    setAuthProfileError(null);
    authFlowInProgressRef.current = true;
    try {
      const user = await authService.loginWithUsername(username, pass, role);
      if (user) {
        authEpochRef.current += 1;
        shownFeaturedPopupKeysRef.current.clear();
        clearFeaturedPopupDismissedInSession(user.id);
        if (user.role === 'admin' && user.adminTier) {
          setVerifiedAdminTier(user.adminTier);
        } else {
          setVerifiedAdminTier(null);
        }
        setCurrentUser(user);
        setIsAuthenticated(true);
        setLoadingAuth(false);
      }
      return user;
    } finally {
      authFlowInProgressRef.current = false;
    }
  };

  const register = async (username: string, email: string, pass: string, name: string, role: Role, extraFields?: Partial<User>) => {
    setAuthProfileError(null);
    setVerifiedAdminTier(null);
    authFlowInProgressRef.current = true;
    try {
      const cleanName = sanitizeFullNameInput(extraFields?.fullName || name);
      const newUser = await authService.registerUser(username, email, pass, {
        ...extraFields,
        fullName: cleanName,
        name: cleanName,
        role
      });
      authEpochRef.current += 1;
      shownFeaturedPopupKeysRef.current.clear();
      clearFeaturedPopupDismissedInSession(newUser.id);
      userDirectoryCache.seedProfiles([newUser]);
      setCurrentUser(newUser);
      setIsAuthenticated(true);
      setLoadingAuth(false);
    } finally {
      authFlowInProgressRef.current = false;
    }
  };

  const logout = async () => {
    const activeUid = auth.currentUser?.uid;
    if (activeUid) {
      try {
        await presenceService.markOffline(activeUid);
      } catch (err) {
        console.warn('Unable to mark presence offline during sign out:', err);
      }
    }
    await authService.logout();
    authEpochRef.current += 1;
    shownFeaturedPopupKeysRef.current.clear();
    clearAllFeaturedPopupDismissedInSession();
    userDirectoryCache.clear();
    setAuthProfileError(null);
    setVerifiedAdminTier(null);
    setIsAuthenticated(false);
    setCurrentUser(UNAUTHENTICATED_USER);
    setActiveChannel('general');
    setTimetable({});
    setGroups([]);
    setNotifications([]);
    setActivityLogs([]);
    setChatMessages([]);
    setUsers([]);
  };

  const updateTimetable = (newTimetable: DayTimetable) => {
    setTimetable(newTimetable);
    if (currentUser.id) {
      timetableService.saveTimetable(currentUser.id, newTimetable).catch(err => {
        console.warn('Error saving timetable:', err);
      });
    }
    addActivityLog('Updated timetable schedule', 'Sync Desk Timetable', 'timetable');
  };

  const addGroup = (group: GroupTeam) => {
    setGroups(prev => [group, ...prev.filter(g => g.id !== group.id)]);
    addActivityLog('Created new team / group', group.name, 'group');
  };

  const markNotificationAsRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    notificationService.markAsRead(id).catch(err => {
      console.warn('Error marking notification as read:', err);
    });
  };

  const addActivityLog = (action: string, target: string, category: ActivityLogItem['category']) => {
    if (!currentUser || !currentUser.id) return;
    const logDoc = {
      actorUid: currentUser.id,
      userName: resolveUserDisplayName(currentUser, 'User'),
      userAvatar: currentUser.avatar || '',
      action,
      target,
      timestamp: new Date().toISOString(),
      category,
      createdAt: new Date().toISOString()
    };
    addDoc(collection(db, 'activityLogs'), logDoc).catch(err => {
      console.warn('Error writing activity log:', err);
    });
  };

  const sendChatMessage = async (
    content: string,
    channelId = activeChannel,
    attachment?: {
      imageUrl?: string;
      imagePublicId?: string;
      deskId?: string;
      channelType?: ChatMessage['channelType'];
    }
  ): Promise<void> => {
    const trimmedContent = content.trim();
    const trimmedImageUrl = (attachment?.imageUrl || '').trim();
    if (!currentUser || !currentUser.id || (!trimmedContent && !trimmedImageUrl)) return;
    if (isUserAccountDeactivated(currentUser) || currentUser.restrictions?.messagingRestricted) {
      throw new Error('Messaging is currently restricted for your account.');
    }
    await chatService.sendMessage({
      senderId: auth.currentUser?.uid || currentUser.id,
      senderName: resolveUserDisplayName(currentUser, 'User'),
      senderAvatar: currentUser.avatar || '',
      senderRole: currentUser.role || 'student',
      content: trimmedContent,
      channelId,
      ...(trimmedImageUrl ? { imageUrl: trimmedImageUrl } : {}),
      ...(attachment?.imagePublicId ? { imagePublicId: attachment.imagePublicId } : {}),
      ...(attachment?.deskId ? { deskId: attachment.deskId } : {}),
      channelType: attachment?.channelType || 'campus'
    });
  };

  const updateUserProfile = useCallback(async (updatedFields: Partial<User>, options?: UpdateProfileOptions) => {
    const targetUid = auth.currentUser?.uid || currentUser.id;
    if (!targetUid) {
      if (options?.throwOnError) {
        throw new Error('No active user session found. Please sign in again.');
      }
      return;
    }

    const isFaculty = currentUser.role === 'faculty' || updatedFields.role === 'faculty';
    const shouldThrow = options?.throwOnError ?? isFaculty;
    const preserveProfileCompleted = options?.preserveProfileCompleted ?? true;

    try {
      await userService.updateUserProfile(targetUid, updatedFields, {
        throwOnError: shouldThrow,
        preserveProfileCompleted
      });
    } catch (err) {
      console.error('Firestore update error:', err);
      if (shouldThrow) {
        throw err;
      }
    }

    setCurrentUser(prev => {
      const nextProfileCompleted =
        updatedFields.profileCompleted !== undefined
          ? updatedFields.profileCompleted
          : preserveProfileCompleted
          ? Boolean(prev.profileCompleted)
          : true;

      return {
        ...prev,
        ...updatedFields,
        profileCompleted: nextProfileCompleted
      };
    });
  }, [currentUser.id, currentUser.role]);

  return (
    <AppContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        switchRole,
        loadingAuth,
        authProfileError,
        retryLoadProfile,
        refreshCurrentUser,
        isAuthenticated,
        verifiedAdminTier,
        login,
        register,
        logout,
        users,
        timetable,
        updateTimetable,
        groups,
        addGroup,
        notifications,
        markNotificationAsRead,
        activityLogs,
        addActivityLog,
        chatMessages,
        sendChatMessage,
        updateUserProfile,
        activeChannel,
        setActiveChannel,
        canShowFeaturedDeskPopup,
        markFeaturedDeskPopupShown,
        dismissFeaturedDeskPopup
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
