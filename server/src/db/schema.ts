import { serial, text, pgTable, timestamp, integer, boolean, pgEnum, json } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Enum definitions
export const userRoleEnum = pgEnum('user_role', ['admin', 'user']);
export const taskPriorityEnum = pgEnum('task_priority', ['low', 'medium', 'high']);
export const taskStatusEnum = pgEnum('task_status', ['todo', 'in_progress', 'done', 'under_review', 'escalated']);
export const notificationChannelEnum = pgEnum('notification_channel', ['in_website', 'in_app', 'email']);
export const notificationTriggerEnum = pgEnum('notification_trigger', ['task_assigned', 'due_date_approaching', 'task_submitted', 'escalation']);

// Users table
export const usersTable = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: userRoleEnum('role').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Tasks table
export const tasksTable = pgTable('tasks', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  due_date: timestamp('due_date').notNull(),
  assignee_id: integer('assignee_id').notNull().references(() => usersTable.id),
  priority: taskPriorityEnum('priority').notNull(),
  status: taskStatusEnum('status').notNull().default('todo'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Notifications table
export const notificationsTable = pgTable('notifications', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull().references(() => usersTable.id),
  title: text('title').notNull(),
  message: text('message').notNull(),
  channels: json('channels').$type<string[]>().notNull(),
  trigger: notificationTriggerEnum('trigger').notNull(),
  task_id: integer('task_id').references(() => tasksTable.id),
  read_at: timestamp('read_at'),
  sent_at: timestamp('sent_at'),
  created_at: timestamp('created_at').defaultNow().notNull()
});

// Escalations table
export const escalationsTable = pgTable('escalations', {
  id: serial('id').primaryKey(),
  task_id: integer('task_id').notNull().references(() => tasksTable.id),
  reason: text('reason').notNull(),
  triggered_by_ai: boolean('triggered_by_ai').notNull().default(false),
  resolved: boolean('resolved').notNull().default(false),
  created_at: timestamp('created_at').defaultNow().notNull(),
  resolved_at: timestamp('resolved_at')
});

// Relations
export const usersRelations = relations(usersTable, ({ many }) => ({
  assignedTasks: many(tasksTable),
  notifications: many(notificationsTable)
}));

export const tasksRelations = relations(tasksTable, ({ one, many }) => ({
  assignee: one(usersTable, {
    fields: [tasksTable.assignee_id],
    references: [usersTable.id]
  }),
  notifications: many(notificationsTable),
  escalations: many(escalationsTable)
}));

export const notificationsRelations = relations(notificationsTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [notificationsTable.user_id],
    references: [usersTable.id]
  }),
  task: one(tasksTable, {
    fields: [notificationsTable.task_id],
    references: [tasksTable.id]
  })
}));

export const escalationsRelations = relations(escalationsTable, ({ one }) => ({
  task: one(tasksTable, {
    fields: [escalationsTable.task_id],
    references: [tasksTable.id]
  })
}));

// TypeScript types for the table schemas
export type User = typeof usersTable.$inferSelect;
export type NewUser = typeof usersTable.$inferInsert;
export type Task = typeof tasksTable.$inferSelect;
export type NewTask = typeof tasksTable.$inferInsert;
export type Notification = typeof notificationsTable.$inferSelect;
export type NewNotification = typeof notificationsTable.$inferInsert;
export type Escalation = typeof escalationsTable.$inferSelect;
export type NewEscalation = typeof escalationsTable.$inferInsert;

// Export all tables and relations for proper query building
export const tables = {
  users: usersTable,
  tasks: tasksTable,
  notifications: notificationsTable,
  escalations: escalationsTable
};