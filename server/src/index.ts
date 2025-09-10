import { initTRPC } from '@trpc/server';
import { createHTTPServer } from '@trpc/server/adapters/standalone';
import 'dotenv/config';
import cors from 'cors';
import superjson from 'superjson';
import { z } from 'zod';

// Import schemas
import {
  createUserInputSchema,
  updateUserInputSchema,
  createTaskInputSchema,
  updateTaskInputSchema,
  taskFilterSchema,
  createNotificationInputSchema,
  createEscalationInputSchema,
  chatbotQueryInputSchema,
  taskPrioritySchema
} from './schema';

// Import handlers
import { createUser } from './handlers/create_user';
import { getUsers } from './handlers/get_users';
import { getUserById } from './handlers/get_user_by_id';
import { updateUser } from './handlers/update_user';
import { createTask } from './handlers/create_task';
import { getTasks } from './handlers/get_tasks';
import { getTasksWithUsers } from './handlers/get_tasks_with_users';
import { getTaskById } from './handlers/get_task_by_id';
import { updateTask } from './handlers/update_task';
import { getUserTasks } from './handlers/get_user_tasks';
import { createNotification } from './handlers/create_notification';
import { getUserNotifications } from './handlers/get_user_notifications';
import { markNotificationRead } from './handlers/mark_notification_read';
import { createEscalation } from './handlers/create_escalation';
import { getEscalations } from './handlers/get_escalations';
import { resolveEscalation } from './handlers/resolve_escalation';
import { processChatbotQuery } from './handlers/chatbot_query';
import { monitorTasksForEscalation, checkTaskDueDates } from './handlers/ai_monitor_tasks';
import { getOverdueTasks } from './handlers/get_overdue_tasks';
import { getTasksByPriority } from './handlers/get_tasks_by_priority';
import { getTaskStatistics } from './handlers/get_task_statistics';

const t = initTRPC.create({
  transformer: superjson,
});

const publicProcedure = t.procedure;
const router = t.router;

const appRouter = router({
  // Health check
  healthcheck: publicProcedure.query(() => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }),

  // User management routes
  createUser: publicProcedure
    .input(createUserInputSchema)
    .mutation(({ input }) => createUser(input)),
    
  getUsers: publicProcedure
    .query(() => getUsers()),
    
  getUserById: publicProcedure
    .input(z.number())
    .query(({ input }) => getUserById(input)),
    
  updateUser: publicProcedure
    .input(updateUserInputSchema)
    .mutation(({ input }) => updateUser(input)),

  // Task management routes
  createTask: publicProcedure
    .input(createTaskInputSchema)
    .mutation(({ input }) => createTask(input)),
    
  getTasks: publicProcedure
    .input(taskFilterSchema.optional())
    .query(({ input }) => getTasks(input)),
    
  getTasksWithUsers: publicProcedure
    .input(taskFilterSchema.optional())
    .query(({ input }) => getTasksWithUsers(input)),
    
  getTaskById: publicProcedure
    .input(z.number())
    .query(({ input }) => getTaskById(input)),
    
  updateTask: publicProcedure
    .input(updateTaskInputSchema)
    .mutation(({ input }) => updateTask(input)),
    
  getUserTasks: publicProcedure
    .input(z.object({
      userId: z.number(),
      filter: taskFilterSchema.optional()
    }))
    .query(({ input }) => getUserTasks(input.userId, input.filter)),

  // Task analytics routes
  getOverdueTasks: publicProcedure
    .query(() => getOverdueTasks()),
    
  getTasksByPriority: publicProcedure
    .input(taskPrioritySchema)
    .query(({ input }) => getTasksByPriority(input)),
    
  getTaskStatistics: publicProcedure
    .query(() => getTaskStatistics()),

  // Notification routes
  createNotification: publicProcedure
    .input(createNotificationInputSchema)
    .mutation(({ input }) => createNotification(input)),
    
  getUserNotifications: publicProcedure
    .input(z.number())
    .query(({ input }) => getUserNotifications(input)),
    
  markNotificationRead: publicProcedure
    .input(z.object({
      notificationId: z.number(),
      userId: z.number()
    }))
    .mutation(({ input }) => markNotificationRead(input.notificationId, input.userId)),

  // Escalation routes
  createEscalation: publicProcedure
    .input(createEscalationInputSchema)
    .mutation(({ input }) => createEscalation(input)),
    
  getEscalations: publicProcedure
    .query(() => getEscalations()),
    
  resolveEscalation: publicProcedure
    .input(z.number())
    .mutation(({ input }) => resolveEscalation(input)),

  // AI Agent routes
  chatbotQuery: publicProcedure
    .input(chatbotQueryInputSchema)
    .mutation(({ input }) => processChatbotQuery(input)),
    
  monitorTasks: publicProcedure
    .mutation(() => monitorTasksForEscalation()),
    
  checkDueDates: publicProcedure
    .mutation(() => checkTaskDueDates()),
});

export type AppRouter = typeof appRouter;

async function start() {
  const port = process.env['SERVER_PORT'] || 2022;
  const server = createHTTPServer({
    middleware: (req, res, next) => {
      cors()(req, res, next);
    },
    router: appRouter,
    createContext() {
      return {};
    },
  });
  server.listen(port);
  console.log(`TRPC server listening at port: ${port}`);
}

start();