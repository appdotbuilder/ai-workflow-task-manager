import { z } from 'zod';

// Enum definitions
export const userRoleSchema = z.enum(['admin', 'user']);
export type UserRole = z.infer<typeof userRoleSchema>;

export const taskPrioritySchema = z.enum(['low', 'medium', 'high']);
export type TaskPriority = z.infer<typeof taskPrioritySchema>;

export const taskStatusSchema = z.enum(['todo', 'in_progress', 'done', 'under_review', 'escalated']);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

export const notificationChannelSchema = z.enum(['in_website', 'in_app', 'email']);
export type NotificationChannel = z.infer<typeof notificationChannelSchema>;

export const notificationTriggerSchema = z.enum(['task_assigned', 'due_date_approaching', 'task_submitted', 'escalation']);
export type NotificationTrigger = z.infer<typeof notificationTriggerSchema>;

// User schemas
export const userSchema = z.object({
  id: z.number(),
  email: z.string().email(),
  name: z.string(),
  role: userRoleSchema,
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type User = z.infer<typeof userSchema>;

export const createUserInputSchema = z.object({
  email: z.string().email(),
  name: z.string(),
  role: userRoleSchema
});

export type CreateUserInput = z.infer<typeof createUserInputSchema>;

export const updateUserInputSchema = z.object({
  id: z.number(),
  email: z.string().email().optional(),
  name: z.string().optional(),
  role: userRoleSchema.optional()
});

export type UpdateUserInput = z.infer<typeof updateUserInputSchema>;

// Task schemas
export const taskSchema = z.object({
  id: z.number(),
  title: z.string(),
  description: z.string().nullable(),
  due_date: z.coerce.date(),
  assignee_id: z.number(),
  priority: taskPrioritySchema,
  status: taskStatusSchema,
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type Task = z.infer<typeof taskSchema>;

export const createTaskInputSchema = z.object({
  title: z.string(),
  description: z.string().nullable(),
  due_date: z.coerce.date(),
  assignee_id: z.number(),
  priority: taskPrioritySchema,
  status: taskStatusSchema.default('todo')
});

export type CreateTaskInput = z.infer<typeof createTaskInputSchema>;

export const updateTaskInputSchema = z.object({
  id: z.number(),
  title: z.string().optional(),
  description: z.string().nullable().optional(),
  due_date: z.coerce.date().optional(),
  assignee_id: z.number().optional(),
  priority: taskPrioritySchema.optional(),
  status: taskStatusSchema.optional()
});

export type UpdateTaskInput = z.infer<typeof updateTaskInputSchema>;

// Notification schemas
export const notificationSchema = z.object({
  id: z.number(),
  user_id: z.number(),
  title: z.string(),
  message: z.string(),
  channels: z.array(notificationChannelSchema),
  trigger: notificationTriggerSchema,
  task_id: z.number().nullable(),
  read_at: z.coerce.date().nullable(),
  sent_at: z.coerce.date().nullable(),
  created_at: z.coerce.date()
});

export type Notification = z.infer<typeof notificationSchema>;

export const createNotificationInputSchema = z.object({
  user_id: z.number(),
  title: z.string(),
  message: z.string(),
  channels: z.array(notificationChannelSchema),
  trigger: notificationTriggerSchema,
  task_id: z.number().nullable()
});

export type CreateNotificationInput = z.infer<typeof createNotificationInputSchema>;

export const updateNotificationInputSchema = z.object({
  id: z.number(),
  read_at: z.coerce.date().nullable().optional(),
  sent_at: z.coerce.date().nullable().optional()
});

export type UpdateNotificationInput = z.infer<typeof updateNotificationInputSchema>;

// AI Agent interaction schemas
export const chatbotQueryInputSchema = z.object({
  query: z.string(),
  admin_user_id: z.number()
});

export type ChatbotQueryInput = z.infer<typeof chatbotQueryInputSchema>;

export const chatbotResponseSchema = z.object({
  response: z.string(),
  data: z.any().optional() // Flexible data structure for query results
});

export type ChatbotResponse = z.infer<typeof chatbotResponseSchema>;

// Escalation schemas
export const escalationSchema = z.object({
  id: z.number(),
  task_id: z.number(),
  reason: z.string(),
  triggered_by_ai: z.boolean(),
  resolved: z.boolean(),
  created_at: z.coerce.date(),
  resolved_at: z.coerce.date().nullable()
});

export type Escalation = z.infer<typeof escalationSchema>;

export const createEscalationInputSchema = z.object({
  task_id: z.number(),
  reason: z.string(),
  triggered_by_ai: z.boolean().default(false)
});

export type CreateEscalationInput = z.infer<typeof createEscalationInputSchema>;

export const updateEscalationInputSchema = z.object({
  id: z.number(),
  resolved: z.boolean().optional(),
  resolved_at: z.coerce.date().nullable().optional()
});

export type UpdateEscalationInput = z.infer<typeof updateEscalationInputSchema>;

// Task view with user information
export const taskWithUserSchema = taskSchema.extend({
  assignee: userSchema
});

export type TaskWithUser = z.infer<typeof taskWithUserSchema>;

// Filter schemas
export const taskFilterSchema = z.object({
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  assignee_id: z.number().optional(),
  overdue: z.boolean().optional()
});

export type TaskFilter = z.infer<typeof taskFilterSchema>;