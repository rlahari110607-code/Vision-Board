import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uuid,
  index,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  fullName: text('full_name').notNull().default('Dreamer'),
  email: text('email').notNull(),
  preferredLanguage: text('preferred_language').notNull().default('en'),
  avatarUrl: text('avatar_url'),
  themePreference: text('theme_preference').notNull().default('light'),
  emailRemindersEnabled: boolean('email_reminders_enabled').notNull().default(true),
  browserRemindersEnabled: boolean('browser_reminders_enabled').notNull().default(false),
  timezone: text('timezone').notNull().default('UTC'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export interface BoardBackground {
  type: 'solid' | 'gradient' | 'pattern';
  value: string;
}

export const visionBoards = pgTable(
  'vision_boards',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    templateId: text('template_id').default('blank'),
    background: jsonb('background')
      .$type<BoardBackground>()
      .notNull()
      .default({ type: 'solid', value: '#FFF9F0' }),
    layoutData: jsonb('layout_data').$type<Record<string, unknown>>().notNull().default({}),
    isPublic: boolean('is_public').notNull().default(false),
    shareToken: text('share_token').unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('vision_boards_user_idx').on(table.userId)],
);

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

export const boardElements = pgTable(
  'board_elements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    boardId: uuid('board_id')
      .references(() => visionBoards.id, { onDelete: 'cascade' })
      .notNull(),
    elementType: text('element_type').notNull(), // text | image | quote | sticker | goal
    content: text('content').notNull().default(''),
    positionX: real('position_x').notNull().default(80),
    positionY: real('position_y').notNull().default(80),
    width: real('width').notNull().default(240),
    height: real('height').notNull().default(160),
    rotation: real('rotation').notNull().default(0),
    styling: jsonb('styling').$type<ElementStyling>().notNull().default({}),
    zIndex: integer('z_index').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('board_elements_board_idx').on(table.boardId)],
);

export const goals = pgTable(
  'goals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    boardId: uuid('board_id').references(() => visionBoards.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('personal'),
    imageUrl: text('image_url'),
    priority: text('priority').notNull().default('medium'), // low | medium | high
    status: text('status').notNull().default('not_started'), // not_started | in_progress | completed | overdue | on_hold
    progress: integer('progress').notNull().default(0),
    startDate: text('start_date').notNull(), // YYYY-MM-DD
    deadline: text('deadline').notNull(), // YYYY-MM-DD
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('goals_user_idx').on(table.userId), index('goals_board_idx').on(table.boardId)],
);

export const milestones = pgTable(
  'milestones',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    goalId: uuid('goal_id')
      .references(() => goals.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    deadline: text('deadline'), // YYYY-MM-DD
    isCompleted: boolean('is_completed').notNull().default(false),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('milestones_goal_idx').on(table.goalId)],
);

export const reminders = pgTable(
  'reminders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    goalId: uuid('goal_id').references(() => goals.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    message: text('message').notNull().default(''),
    reminderDate: text('reminder_date'), // YYYY-MM-DD
    reminderTime: text('reminder_time').notNull().default('09:00'), // HH:mm
    frequency: text('frequency').notNull().default('daily'), // once | daily | weekly | deadline | milestone | checkin
    notificationType: text('notification_type').notNull().default('in_app'), // in_app | browser | email | all
    timezone: text('timezone').notNull().default('UTC'),
    isActive: boolean('is_active').notNull().default(true),
    nextRunAt: timestamp('next_run_at').notNull(),
    lastRunAt: timestamp('last_run_at'),
    retryCount: integer('retry_count').notNull().default(0),
    lastError: text('last_error'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('reminders_user_idx').on(table.userId),
    index('reminders_next_run_idx').on(table.isActive, table.nextRunAt),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    reminderId: uuid('reminder_id').references(() => reminders.id, { onDelete: 'set null' }),
    dedupeKey: text('dedupe_key').unique(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    type: text('type').notNull().default('reminder'), // reminder | deadline | milestone | achievement | system
    isRead: boolean('is_read').notNull().default(false),
    emailSent: boolean('email_sent').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId)],
);

export const quotes = pgTable(
  'quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    quoteText: text('quote_text').notNull(),
    author: text('author').notNull().default('Personal Note'),
    isFavorite: boolean('is_favorite').notNull().default(false),
    isAffirmation: boolean('is_affirmation').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('quotes_user_idx').on(table.userId)],
);

export const checkIns = pgTable(
  'check_ins',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mood: text('mood').notNull().default('focused'),
    note: text('note').notNull().default(''),
    checkInDate: text('check_in_date').notNull(), // YYYY-MM-DD
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('check_ins_user_idx').on(table.userId)],
);

export const activities = pgTable(
  'activities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    activityType: text('activity_type').notNull(),
    description: text('description').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('activities_user_idx').on(table.userId)],
);

export const uploads = pgTable(
  'uploads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    dataBase64: text('data_base64').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('uploads_user_idx').on(table.userId)],
);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  boards: many(visionBoards),
  goals: many(goals),
  reminders: many(reminders),
  notifications: many(notifications),
  quotes: many(quotes),
  activities: many(activities),
  checkIns: many(checkIns),
  uploads: many(uploads),
}));

export const visionBoardsRelations = relations(visionBoards, ({ one, many }) => ({
  owner: one(users, { fields: [visionBoards.userId], references: [users.id] }),
  elements: many(boardElements),
  goals: many(goals),
}));

export const boardElementsRelations = relations(boardElements, ({ one }) => ({
  board: one(visionBoards, { fields: [boardElements.boardId], references: [visionBoards.id] }),
}));

export const goalsRelations = relations(goals, ({ one, many }) => ({
  owner: one(users, { fields: [goals.userId], references: [users.id] }),
  board: one(visionBoards, { fields: [goals.boardId], references: [visionBoards.id] }),
  milestones: many(milestones),
  reminders: many(reminders),
}));

export const milestonesRelations = relations(milestones, ({ one }) => ({
  goal: one(goals, { fields: [milestones.goalId], references: [goals.id] }),
}));

export const remindersRelations = relations(reminders, ({ one }) => ({
  owner: one(users, { fields: [reminders.userId], references: [users.id] }),
  goal: one(goals, { fields: [reminders.goalId], references: [goals.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  owner: one(users, { fields: [notifications.userId], references: [users.id] }),
  reminder: one(reminders, { fields: [notifications.reminderId], references: [reminders.id] }),
}));
