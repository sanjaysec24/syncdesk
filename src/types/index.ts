export type Role = 'admin' | 'student' | 'faculty';

export type AdminTier = 'super_admin' | 'admin';

export type FacultyOnboardingStep =
  | 'VERIFY_EMAIL'
  | 'PROFILE_COMPLETE'
  | 'TIMETABLE'
  | 'AVAILABLE_DESKS'
  | 'DASHBOARD';

export type OnboardingStep =
  | 'email_verification'
  | 'profile_completion'
  | 'timetable_setup'
  | 'desk_discovery'
  | 'completed';

export interface UserResume {
  url: string;
  fileName: string;
  fileSize: number;
  contentType: string;
  storagePath: string;
  uploadedAt: string;
}

export interface UserPrivacySettings {
  showEmail: boolean;
  showPhone: boolean;
  showWhatsapp: boolean;
  publicProfileEnabled: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  adminTier?: AdminTier;
  department: string;
  year?: string; // For students e.g. "3rd Year CSE"
  designation?: string; // For faculty e.g. "Associate Professor"
  regNumber?: string;
  employeeId?: string;
  avatar: string;
  avatarPath?: string;
  coverPhoto?: string;
  coverPhotoPath?: string;
  coverPosition?: string;
  status: 'free' | 'busy' | 'in-class' | 'in-lab' | 'offline';
  currentLocation?: string;
  bio?: string;
  phone?: string;
  whatsappNumber?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  skills?: string[];
  interests?: string[];
  areasOfExpertise?: string[];
  resume?: UserResume | null;
  privacySettings?: UserPrivacySettings;
  emailVerified?: boolean;
  timetableSubmitted: boolean;
  profileCompleted: boolean;
  timetableCompleted?: boolean;
  timetableStatus?: 'DRAFT' | 'FINALIZED';
  deskJoined?: boolean;
  deskDiscoverySkipped?: boolean;
  deskDiscoveryCompleted?: boolean;
  onboardingCompleted?: boolean;
  onboardingStep?: OnboardingStep;
  currentOnboardingStep?: FacultyOnboardingStep;
  joinedDeskIds?: string[];
  pendingDeskRequestIds?: string[];
  rejectedDeskRequestIds?: string[];
  pendingMembershipRequests?: Record<
    string,
    {
      requestId: string;
      deskId: string;
      uid: string;
      role?: Role;
      status: 'pending' | 'rejected' | 'approved';
      requestedAt: string;
      reviewedAt?: string;
    }
  >;
  updatedAt?: string;
  weeklyOffDays?: DayOfWeek[];
  facultyTimetableClasses?: FacultyClassEntry[];
}

export type DayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';

export type FacultyPeriodId = 'P1' | 'P2' | 'P3' | 'P4';

export interface FacultyClassEntry {
  id: string;
  facultyUid?: string;
  subCode: string;
  subName: string;
  day: DayOfWeek;
  periodId: FacultyPeriodId;
  slotId?: string; // Backward-compatible alias
  startTime: string;
  endTime: string;
  slotTag: string; // Custom Slot Name / Identifier (e.g. "Slot I – Section A")
  studentStrength: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface FacultyTimetableRecord {
  uid: string;
  role: 'faculty';
  weeklyOffDays: DayOfWeek[];
  facultyClasses: FacultyClassEntry[];
  status: 'DRAFT' | 'FINALIZED';
  createdAt: string;
  updatedAt: string;
  finalizedAt?: string;
}

export interface PeriodSlot {
  periodNumber: number; // 1 to 6
  timeRange: string;    // e.g. "09:00 AM - 09:55 AM"
  title: string;        // e.g. "Data Structures" or "Free"
  code?: string;        // e.g. "CSE302"
  room?: string;        // e.g. "Idea Lab 304" or "LH-201"
  type: 'lecture' | 'lab' | 'free' | 'break' | 'meeting' | 'project';
  facultyName?: string;
}

export type DayTimetable = {
  [key in DayOfWeek]?: PeriodSlot[];
};

export const STANDARD_PERIODS = [
  { periodNumber: 1, timeRange: '08:30 AM - 09:20 AM' },
  { periodNumber: 2, timeRange: '09:20 AM - 10:10 AM' },
  { periodNumber: 3, timeRange: '10:25 AM - 11:15 AM' },
  { periodNumber: 4, timeRange: '11:15 AM - 12:05 PM' },
  { periodNumber: 5, timeRange: '01:00 PM - 01:50 PM' },
  { periodNumber: 6, timeRange: '01:50 PM - 02:40 PM' }
];

export type DeskIconKey =
  | 'building'
  | 'lightbulb'
  | 'cpu'
  | 'code'
  | 'flask'
  | 'users'
  | 'award'
  | 'layers';

export interface GroupTeam {
  id: string;
  name: string;
  description: string;
  purpose?: string;
  department?: string;
  category: 'AICTE Idea Lab' | 'Capstone Project' | 'Department Club' | 'Research Cell' | 'Hackathon';
  leaderId: string;
  membersCount: number;
  meetingTime: string;
  room: string;
  avatar: string;
  iconKey?: DeskIconKey;
  members: string[]; // user ids
  joiningPolicy?: 'open' | 'approval' | 'restricted';
  pendingRequests?: string[]; // user ids requesting to join
  isFeatured?: boolean;
  featured?: boolean;
  featuredOrder?: number | null;
  featuredRank?: number | null;
  status?: 'active' | 'archived' | 'inactive';
  groupStatus?: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  deskId?: string;
  isActive?: boolean;
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string | null;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: 'alert' | 'timetable' | 'group' | 'system' | 'message';
  linkTo?: string;
}

export interface ActivityLogItem {
  id: string;
  userName: string;
  userAvatar: string;
  action: string;
  target: string;
  timestamp: string;
  category: 'timetable' | 'profile' | 'group' | 'admin' | 'security';
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderRole: Role;
  content: string;
  timestamp: string;
  channelId?: string; // e.g., "general", "idea-lab", "cse-3rd"
}
