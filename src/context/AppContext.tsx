import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, Role, DayTimetable, GroupTeam, NotificationItem, ActivityLogItem, ChatMessage } from '../types';
import { authService, userService, deskService, groupService, chatService, notificationService } from '../services';
import { MOCK_USERS, MOCK_TIMETABLE, MOCK_GROUPS, MOCK_NOTIFICATIONS, MOCK_ACTIVITY_LOGS, MOCK_CHAT_MESSAGES } from '../mock/mockData';

interface AppContextType {
  currentUser: User;
  setCurrentUser: (user: User) => void;
  switchRole: (role: Role) => void;
  loadingAuth: boolean;
  login: (username: string, pass: string, role?: Role) => Promise<void>;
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
  updateUserProfile: (updatedFields: Partial<User>) => Promise<void>;
  activeChannel: string;
  setActiveChannel: (channel: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User>(MOCK_USERS[3]);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);
  const [users, setUsers] = useState<User[]>(MOCK_USERS);
  const [timetable, setTimetable] = useState<DayTimetable>(MOCK_TIMETABLE);
  const [groups, setGroups] = useState<GroupTeam[]>(MOCK_GROUPS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(MOCK_NOTIFICATIONS);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>(MOCK_ACTIVITY_LOGS);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(MOCK_CHAT_MESSAGES);
  const [activeChannel, setActiveChannel] = useState<string>('general');

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChange(async (firebaseUser) => {
      setLoadingAuth(true);
      if (firebaseUser) {
        try {
          const profile = await userService.getUserProfile(firebaseUser.uid);
          if (profile) {
            setCurrentUser(profile);
          }
        } catch (err) {
          console.error('Error loading Firestore profile:', err);
        }
      }
      setLoadingAuth(false);
    });

    return () => unsubscribe();
  }, []);

  const switchRole = (role: Role) => {
    const targetUser = users.find(u => u.role === role) || users[0];
    setCurrentUser(targetUser);
  };

  const login = async (username: string, pass: string, role?: Role) => {
    const user = await authService.loginWithUsername(username, pass, role);
    if (user) {
      setCurrentUser(user);
    }
  };

  const register = async (username: string, email: string, pass: string, name: string, role: Role, extraFields?: Partial<User>) => {
    const newUser = await authService.registerUser(username, email, pass, { name, role, ...extraFields });
    setCurrentUser(newUser);
  };

  const logout = async () => {
    await authService.logout();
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

  const updateUserProfile = async (updatedFields: Partial<User>) => {
    if (!currentUser) return;
    try {
      await userService.updateUserProfile(currentUser.id, updatedFields);
    } catch (err) {
      console.error('Firestore update error:', err);
    }
    const updated = { ...currentUser, ...updatedFields, profileCompleted: true };
    setCurrentUser(updated);
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        switchRole,
        loadingAuth,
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
