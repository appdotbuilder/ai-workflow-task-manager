import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable, escalationsTable, notificationsTable } from '../db/schema';
import { type CreateUserInput, type CreateTaskInput } from '../schema';
import { monitorTasksForEscalation, checkTaskDueDates } from '../handlers/ai_monitor_tasks';
import { eq, and } from 'drizzle-orm';

// Test data
const testUser: CreateUserInput = {
  email: 'user@test.com',
  name: 'Test User',
  role: 'user'
};

const testAdmin: CreateUserInput = {
  email: 'admin@test.com',
  name: 'Test Admin',
  role: 'admin'
};

describe('AI Monitor Tasks', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let userId: number;
  let adminId: number;

  beforeEach(async () => {
    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: testUser.email,
        name: testUser.name,
        role: testUser.role
      })
      .returning()
      .execute();
    userId = userResult[0].id;

    // Create test admin
    const adminResult = await db.insert(usersTable)
      .values({
        email: testAdmin.email,
        name: testAdmin.name,
        role: testAdmin.role
      })
      .returning()
      .execute();
    adminId = adminResult[0].id;
  });

  describe('monitorTasksForEscalation', () => {
    it('should escalate overdue tasks', async () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      const overdueTask: CreateTaskInput = {
        title: 'Overdue Task',
        description: 'This task is overdue',
        due_date: yesterday,
        assignee_id: userId,
        priority: 'medium',
        status: 'in_progress'
      };

      // Create overdue task
      const taskResult = await db.insert(tasksTable)
        .values({
          title: overdueTask.title,
          description: overdueTask.description,
          due_date: overdueTask.due_date,
          assignee_id: overdueTask.assignee_id,
          priority: overdueTask.priority,
          status: overdueTask.status
        })
        .returning()
        .execute();

      const taskId = taskResult[0].id;

      // Run monitoring
      const escalations = await monitorTasksForEscalation();

      // Verify escalation was created
      expect(escalations).toHaveLength(1);
      expect(escalations[0].task_id).toEqual(taskId);
      expect(escalations[0].triggered_by_ai).toBe(true);
      expect(escalations[0].reason).toMatch(/overdue by \d+ day\(s\)/i);

      // Verify task status was updated
      const updatedTask = await db.select()
        .from(tasksTable)
        .where(eq(tasksTable.id, taskId))
        .execute();

      expect(updatedTask[0].status).toEqual('escalated');

      // Verify notifications were created (user + admin)
      const notifications = await db.select()
        .from(notificationsTable)
        .where(eq(notificationsTable.task_id, taskId))
        .execute();

      expect(notifications).toHaveLength(2);
      
      // Check user notification
      const userNotification = notifications.find(n => n.user_id === userId);
      expect(userNotification).toBeDefined();
      expect(userNotification!.trigger).toEqual('escalation');
      expect(userNotification!.title).toEqual('Task Escalated');

      // Check admin notification
      const adminNotification = notifications.find(n => n.user_id === adminId);
      expect(adminNotification).toBeDefined();
      expect(adminNotification!.trigger).toEqual('escalation');
      expect(adminNotification!.title).toEqual('Task Escalation Alert');
    });

    it('should escalate high priority tasks due within 24 hours', async () => {
      const tomorrow = new Date();
      tomorrow.setHours(tomorrow.getHours() + 12); // 12 hours from now

      const urgentTask: CreateTaskInput = {
        title: 'Urgent Task',
        description: 'High priority task due soon',
        due_date: tomorrow,
        assignee_id: userId,
        priority: 'high',
        status: 'todo'
      };

      // Create urgent task
      const taskResult = await db.insert(tasksTable)
        .values({
          title: urgentTask.title,
          description: urgentTask.description,
          due_date: urgentTask.due_date,
          assignee_id: urgentTask.assignee_id,
          priority: urgentTask.priority,
          status: urgentTask.status
        })
        .returning()
        .execute();

      const taskId = taskResult[0].id;

      // Run monitoring
      const escalations = await monitorTasksForEscalation();

      // Verify escalation was created
      expect(escalations).toHaveLength(1);
      expect(escalations[0].task_id).toEqual(taskId);
      expect(escalations[0].reason).toMatch(/high priority task due within 24 hours/i);
    });

    it('should escalate tasks stuck in progress for too long', async () => {
      const eightDaysAgo = new Date();
      eightDaysAgo.setDate(eightDaysAgo.getDate() - 8);

      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);

      const stuckTask: CreateTaskInput = {
        title: 'Stuck Task',
        description: 'Task stuck in progress',
        due_date: tomorrow,
        assignee_id: userId,
        priority: 'medium',
        status: 'in_progress'
      };

      // Create task that's been in progress for 8 days
      const taskResult = await db.insert(tasksTable)
        .values({
          title: stuckTask.title,
          description: stuckTask.description,
          due_date: stuckTask.due_date,
          assignee_id: stuckTask.assignee_id,
          priority: stuckTask.priority,
          status: stuckTask.status,
          updated_at: eightDaysAgo // Set updated_at to 8 days ago
        })
        .returning()
        .execute();

      const taskId = taskResult[0].id;

      // Run monitoring
      const escalations = await monitorTasksForEscalation();

      // Verify escalation was created
      expect(escalations).toHaveLength(1);
      expect(escalations[0].task_id).toEqual(taskId);
      expect(escalations[0].reason).toMatch(/has been in progress for \d+ days/i);
    });

    it('should not escalate completed tasks', async () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      const completedTask: CreateTaskInput = {
        title: 'Completed Task',
        description: 'This task is done',
        due_date: yesterday,
        assignee_id: userId,
        priority: 'high',
        status: 'done'
      };

      // Create completed task
      await db.insert(tasksTable)
        .values({
          title: completedTask.title,
          description: completedTask.description,
          due_date: completedTask.due_date,
          assignee_id: completedTask.assignee_id,
          priority: completedTask.priority,
          status: completedTask.status
        })
        .execute();

      // Run monitoring
      const escalations = await monitorTasksForEscalation();

      // Verify no escalations were created
      expect(escalations).toHaveLength(0);
    });

    it('should not escalate tasks with existing unresolved escalations', async () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      const overdueTask: CreateTaskInput = {
        title: 'Already Escalated Task',
        description: 'This task already has an escalation',
        due_date: yesterday,
        assignee_id: userId,
        priority: 'medium',
        status: 'escalated'
      };

      // Create overdue task
      const taskResult = await db.insert(tasksTable)
        .values({
          title: overdueTask.title,
          description: overdueTask.description,
          due_date: overdueTask.due_date,
          assignee_id: overdueTask.assignee_id,
          priority: overdueTask.priority,
          status: overdueTask.status
        })
        .returning()
        .execute();

      const taskId = taskResult[0].id;

      // Create existing escalation
      await db.insert(escalationsTable)
        .values({
          task_id: taskId,
          reason: 'Previous escalation',
          triggered_by_ai: false,
          resolved: false
        })
        .execute();

      // Run monitoring
      const escalations = await monitorTasksForEscalation();

      // Verify no new escalations were created
      expect(escalations).toHaveLength(0);
    });

    it('should handle low priority tasks correctly', async () => {
      const tomorrow = new Date();
      tomorrow.setHours(tomorrow.getHours() + 12);

      const lowPriorityTask: CreateTaskInput = {
        title: 'Low Priority Task',
        description: 'Low priority task due soon',
        due_date: tomorrow,
        assignee_id: userId,
        priority: 'low',
        status: 'todo'
      };

      // Create low priority task
      await db.insert(tasksTable)
        .values({
          title: lowPriorityTask.title,
          description: lowPriorityTask.description,
          due_date: lowPriorityTask.due_date,
          assignee_id: lowPriorityTask.assignee_id,
          priority: lowPriorityTask.priority,
          status: lowPriorityTask.status
        })
        .execute();

      // Run monitoring
      const escalations = await monitorTasksForEscalation();

      // Verify no escalations were created for low priority task
      expect(escalations).toHaveLength(0);
    });
  });

  describe('checkTaskDueDates', () => {
    it('should create notifications for tasks due within 24 hours', async () => {
      const inTwelveHours = new Date();
      inTwelveHours.setHours(inTwelveHours.getHours() + 12);

      const upcomingTask: CreateTaskInput = {
        title: 'Task Due Soon',
        description: 'This task is due in 12 hours',
        due_date: inTwelveHours,
        assignee_id: userId,
        priority: 'medium',
        status: 'todo'
      };

      // Create upcoming task
      const taskResult = await db.insert(tasksTable)
        .values({
          title: upcomingTask.title,
          description: upcomingTask.description,
          due_date: upcomingTask.due_date,
          assignee_id: upcomingTask.assignee_id,
          priority: upcomingTask.priority,
          status: upcomingTask.status
        })
        .returning()
        .execute();

      const taskId = taskResult[0].id;

      // Run due date checking
      await checkTaskDueDates();

      // Verify notification was created
      const notifications = await db.select()
        .from(notificationsTable)
        .where(and(
          eq(notificationsTable.task_id, taskId),
          eq(notificationsTable.trigger, 'due_date_approaching')
        ))
        .execute();

      expect(notifications).toHaveLength(1);
      expect(notifications[0].user_id).toEqual(userId);
      expect(notifications[0].title).toEqual('Task Due Soon');
      expect(notifications[0].message).toMatch(/due in \d+ hour\(s\)/i);
      expect(notifications[0].channels).toEqual(['in_website', 'in_app']);
    });

    it('should not create notifications for completed tasks', async () => {
      const inTwelveHours = new Date();
      inTwelveHours.setHours(inTwelveHours.getHours() + 12);

      const completedTask: CreateTaskInput = {
        title: 'Completed Task',
        description: 'This task is already done',
        due_date: inTwelveHours,
        assignee_id: userId,
        priority: 'medium',
        status: 'done'
      };

      // Create completed task
      await db.insert(tasksTable)
        .values({
          title: completedTask.title,
          description: completedTask.description,
          due_date: completedTask.due_date,
          assignee_id: completedTask.assignee_id,
          priority: completedTask.priority,
          status: completedTask.status
        })
        .execute();

      // Run due date checking
      await checkTaskDueDates();

      // Verify no notifications were created
      const notifications = await db.select()
        .from(notificationsTable)
        .where(eq(notificationsTable.trigger, 'due_date_approaching'))
        .execute();

      expect(notifications).toHaveLength(0);
    });

    it('should not create duplicate notifications', async () => {
      const inTwelveHours = new Date();
      inTwelveHours.setHours(inTwelveHours.getHours() + 12);

      const upcomingTask: CreateTaskInput = {
        title: 'Task Due Soon',
        description: 'This task is due in 12 hours',
        due_date: inTwelveHours,
        assignee_id: userId,
        priority: 'medium',
        status: 'todo'
      };

      // Create upcoming task
      const taskResult = await db.insert(tasksTable)
        .values({
          title: upcomingTask.title,
          description: upcomingTask.description,
          due_date: upcomingTask.due_date,
          assignee_id: upcomingTask.assignee_id,
          priority: upcomingTask.priority,
          status: upcomingTask.status
        })
        .returning()
        .execute();

      const taskId = taskResult[0].id;

      // Run due date checking twice
      await checkTaskDueDates();
      await checkTaskDueDates();

      // Verify only one notification was created
      const notifications = await db.select()
        .from(notificationsTable)
        .where(and(
          eq(notificationsTable.task_id, taskId),
          eq(notificationsTable.trigger, 'due_date_approaching')
        ))
        .execute();

      expect(notifications).toHaveLength(1);
    });

    it('should not create notifications for tasks due after 24 hours', async () => {
      const inTwentySixHours = new Date();
      inTwentySixHours.setHours(inTwentySixHours.getHours() + 26);

      const futureTask: CreateTaskInput = {
        title: 'Future Task',
        description: 'This task is due in 26 hours',
        due_date: inTwentySixHours,
        assignee_id: userId,
        priority: 'medium',
        status: 'todo'
      };

      // Create future task
      await db.insert(tasksTable)
        .values({
          title: futureTask.title,
          description: futureTask.description,
          due_date: futureTask.due_date,
          assignee_id: futureTask.assignee_id,
          priority: futureTask.priority,
          status: futureTask.status
        })
        .execute();

      // Run due date checking
      await checkTaskDueDates();

      // Verify no notifications were created
      const notifications = await db.select()
        .from(notificationsTable)
        .where(eq(notificationsTable.trigger, 'due_date_approaching'))
        .execute();

      expect(notifications).toHaveLength(0);
    });

    it('should not create notifications for overdue tasks', async () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      const overdueTask: CreateTaskInput = {
        title: 'Overdue Task',
        description: 'This task is already overdue',
        due_date: yesterday,
        assignee_id: userId,
        priority: 'medium',
        status: 'todo'
      };

      // Create overdue task
      await db.insert(tasksTable)
        .values({
          title: overdueTask.title,
          description: overdueTask.description,
          due_date: overdueTask.due_date,
          assignee_id: overdueTask.assignee_id,
          priority: overdueTask.priority,
          status: overdueTask.status
        })
        .execute();

      // Run due date checking
      await checkTaskDueDates();

      // Verify no notifications were created
      const notifications = await db.select()
        .from(notificationsTable)
        .where(eq(notificationsTable.trigger, 'due_date_approaching'))
        .execute();

      expect(notifications).toHaveLength(0);
    });
  });
});