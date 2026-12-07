import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User, Role, DayTimetable, GroupTeam, NotificationItem, ActivityLogItem, ChatMessage } from '../types';
import { authService, userService, facultyOnboardingService } from '../services';
import { auth } from '../lib/firebase';
import { MOCK_USERS, MOCK_TIMETABLE, MOCK_GROUPS, MOCK_NOTIFICATIONS, MOCK_ACTIVITY_LOGS, MOCK_CHAT_MESSAGES } from '../mock/mockData';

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
  sendChatMessage: (content: string, channelId?: string) => void;
  updateUserProfile: (updatedFields: Partial<User>, options?: UpdateProfileOptions) => Promise<void>;
  activeChannel: string;
  setActiveChannel: (channel: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User>(MOCK_USERS[3]);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);
  const [authProfileError, setAuthProfileError] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [users] = useState<User[]>(MOCK_USERS);
  const [timetable, setTimetable] = useState<DayTimetable>(MOCK_TIMETABLE);
  const [groups, setGroups] = useState<GroupTeam[]>(MOCK_GROUPS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(MOCK_NOTIFICATIONS);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>(MOCK_ACTIVITY_LOGS);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(MOCK_CHAT_MESSAGES);
  const [activeChannel, setActiveChannel] = useState<string>('general');

  const hydrateFromFirebaseUid = useCallback(async (uid: string): Promise<User | null> => {
    setAuthProfileError(null);
    const strictProfile = await userService.getUserProfileStrict(uid);
    if (strictProfile) {
      if (strictProfile.role === 'faculty') {
        const resolved = await facultyOnboardingService.syncAndResolveFacultyState(uid, strictProfile);
        setCurrentUser(resolved.user);
        return resolved.user;
      }
      setCurrentUser(strictProfile);
      return strictProfile;
    }

    const fallbackProfile = await userService.getUserProfile(uid);
    if (fallbackProfile) {
      setCurrentUser(fallbackProfile);
    }
    return fallbackProfile;
  }, []);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChange(async (firebaseUser) => {
      setLoadingAuth(true);
      setAuthProfileError(null);
      if (firebaseUser) {
        setIsAuthenticated(true);
        try {
          await hydrateFromFirebaseUid(firebaseUser.uid);
        } catch (err: any) {
          console.error('Error loading Firestore profile:', err);
          setAuthProfileError(err?.message || 'Unable to load your saved account progress from the server.');
        }
      } else {
        setIsAuthenticated(false);
      }
      setLoadingAuth(false);
    });

    return () => unsubscribe();
  }, [hydrateFromFirebaseUid]);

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

  const refreshCurrentUser = async (): Promise<User | null> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;
    try {
      return await hydrateFromFirebaseUid(uid);
    } catch (err: any) {
      console.error('Failed to refresh user state:', err);
      throw err;
    }
  };

  const switchRole = (role: Role) => {
    const targetUser = users.find(u => u.role === role) || users[0];
    setCurrentUser(targetUser);
  };

  const login = async (username: string, pass: string, role?: Role): Promise<User | null> => {
    setAuthProfileError(null);
    const user = await authService.loginWithUsername(username, pass, role);
    if (user) {
      setCurrentUser(user);
      setIsAuthenticated(true);
    }
    return user;
  };

  const register = async (username: string, email: string, pass: string, name: string, role: Role, extraFields?: Partial<User>) => {
    setAuthProfileError(null);
    const newUser = await authService.registerUser(username, email, pass, { name, role, ...extraFields });
    setCurrentUser(newUser);
    setIsAuthenticated(true);
  };

  const logout = async () => {
    await authService.logout();
    setAuthProfileError(null);
    setIsAuthenticated(false);
    setCurrentUser(MOCK_USERS[3]);
  };

  const updateTimetable = (newTimetable: DayTimetable) => {
    setTimetable(newTimetable);
    addActivityLog('Updated master timetable for', 'Saveetha Engineering College', 'timetable');
  };

  const addGroup = (group: GroupTeam) => {
    setGroups([group, ...groups]);
    addActivityLog('Created new team / group', group.name, 'group');
  };

  const markNotificationAsRead = (id: string) => {
    setNotifications(notifications.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const addActivityLog = (action: string, target: string, category: ActivityLogItem['category']) => {
    if (!currentUser) return;
    const newLog: ActivityLogItem = {
      id: `log-${Date.now()}`,
      userName: currentUser.name,
      userAvatar: currentUser.avatar,
      action,
      target,
      timestamp: 'Just now',
      category
    };
    setActivityLogs([newLog, ...activityLogs]);
  };

  const sendChatMessage = (content: string, channelId = activeChannel) => {
    if (!currentUser) return;
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar,
      senderRole: currentUser.role,
      content,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      channelId
    };
    setChatMessages([...chatMessages, newMsg]);
  };

  const updateUserProfile = async (updatedFields: Partial<User>, options?: UpdateProfileOptions) => {
    if (!currentUser) return;

    const isFaculty = currentUser.role === 'faculty' || updatedFields.role === 'faculty';
    const shouldThrow = options?.throwOnError ?? isFaculty;
    const preserveProfileCompleted = options?.preserveProfileCompleted ?? isFaculty;

    try {
      await userService.updateUserProfile(currentUser.id, updatedFields, {
        throwOnError: shouldThrow,
        preserveProfileCompleted
      });
    } catch (err) {
      console.error('Firestore update error:', err);
      if (shouldThrow) {
        throw err;
      }
    }

    const nextProfileCompleted =
      updatedFields.profileCompleted !== undefined
        ? updatedFields.profileCompleted
        : preserveProfileCompleted
        ? Boolean(currentUser.profileCompleted)
        : true;

    const updated: User = {
      ...currentUser,
      ...updatedFields,
      profileCompleted: nextProfileCompleted
    };
    setCurrentUser(updated);
  };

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
        setActiveChannel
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
