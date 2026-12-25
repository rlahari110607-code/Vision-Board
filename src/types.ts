export type LanguageCode = 'en' | 'te' | 'hi' | 'ta';

export interface UserProfile {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  preferredLanguage: LanguageCode;
  avatarUrl: string | null;
  themePreference: 'light' | 'dark';
  emailRemindersEnabled: boolean;
  browserRemindersEnabled: boolean;
  timezone: string;
  createdAt: string;
}

export interface BoardBackground {
  type: 'solid' | 'gradient' | 'pattern';
  value: string;
}

export interface ElementStyling {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  color?: string;
  backgroundColor?: string;
  borderRadius?: number;
  textAlign?: 'left' | 'center' | 'right';
  opacity?: number;
  shadow?: boolean;
  borderColor?: string;
  borderWidth?: number;
  caption?: string;
}

export interface BoardElement {
  id: string;
  boardId?: string;
  elementType: 'text' | 'image' | 'quote' | 'sticker' | 'goal';
  content: string;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  rotation?: number;
  styling: ElementStyling;
  zIndex: number;
}

export interface VisionBoard {
  id: string;
  title: string;
  description: string;
  templateId: string | null;
  background: BoardBackground;
  isPublic: boolean;
  shareToken: string | null;
  createdAt: string;
  updatedAt: string;
  elements: BoardElement[];
}

export interface Milestone {
  id: string;
  goalId: string;
  title: string;
  description: string;
  deadline: string | null;
  isCompleted: boolean;
  completedAt: string | null;
}

export type GoalCategory =
  | 'career'
  | 'health'
  | 'finance'
  | 'education'
  | 'travel'
  | 'personal'
  | 'relationships'
  | 'creativity';

export type GoalPriority = 'low' | 'medium' | 'high';
export type GoalStatus = 'not_started' | 'in_progress' | 'completed' | 'overdue' | 'on_hold';

export interface Goal {
  id: string;
  boardId: string | null;
  title: string;
  description: string;
  category: GoalCategory;
  imageUrl: string | null;
  priority: GoalPriority;
  status: GoalStatus;
  progress: number;
  startDate: string;
  deadline: string;
  notes: string;
  milestones: Milestone[];
  createdAt: string;
  updatedAt: string;
}

export interface Reminder {
  id: string;
  goalId: string | null;
  title: string;
  message: string;
  reminderDate: string | null;
  reminderTime: string;
  frequency: 'once' | 'daily' | 'weekly' | 'deadline' | 'milestone' | 'checkin';
  notificationType: 'in_app' | 'browser' | 'email' | 'all';
  timezone: string;
  isActive: boolean;
  nextRunAt: string;
  lastRunAt: string | null;
  retryCount: number;
  lastError: string | null;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'reminder' | 'deadline' | 'milestone' | 'achievement' | 'system';
  isRead: boolean;
  emailSent: boolean;
  createdAt: string;
}

export interface SavedQuote {
  id: string;
  quoteText: string;
  author: string;
  isFavorite: boolean;
  isAffirmation: boolean;
  createdAt: string;
}

export interface Activity {
  id: string;
  activityType: string;
  description: string;
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  date: string;
  type: 'goal' | 'milestone' | 'reminder' | 'completed';
  title: string;
  details: string;
  status: string;
  progress?: number;
  priority?: string;
  entityId: string;
}

export interface CheckIn {
  id: string;
  mood: string;
  note: string;
  checkInDate: string;
  createdAt: string;
}
