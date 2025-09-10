import { db } from '../db';
import { tasksTable, escalationsTable, notificationsTable, usersTable } from '../db/schema';
import { type Task, type Escalation, type CreateEscalationInput, type CreateNotificationInput } from '../schema';
import { eq, and, or, lt, gte, isNull, inArray } from 'drizzle-orm';
import { SQL } from 'drizzle-orm';

export async function monitorTasksForEscalation(): Promise<Escalation[]> {
  try {
    const now = new Date();
    const escalations: Escalation[] = [];

    // Get all active tasks (not done) that haven't been escalated yet
    const conditions: SQL<unknown>[] = [
      // Task is not done
      inArray(tasksTable.status, ['todo', 'in_progress', 'under_review']),
      // No unresolved escalations exist
      isNull(escalationsTable.id)
    ];

    const query = db.select()
      .from(tasksTable)
      .leftJoin(escalationsTable, and(
        eq(escalationsTable.task_id, tasksTable.id),
        eq(escalationsTable.resolved, false)
      ))
      .where(and(...conditions));

    const results = await query.execute();

    for (const result of results) {
      const task = result.tasks;
      let shouldEscalate = false;
      let escalationReason = '';

      // Check if task is overdue
      if (task.due_date < now) {
        shouldEscalate = true;
        const daysOverdue = Math.ceil((now.getTime() - task.due_date.getTime()) / (1000 * 60 * 60 * 24));
        escalationReason = `Task is overdue by ${daysOverdue} day(s)`;
      }
      // Check if high priority task is within 24 hours of due date
      else if (task.priority === 'high') {
        const hoursUntilDue = (task.due_date.getTime() - now.getTime()) / (1000 * 60 * 60);
        if (hoursUntilDue <= 24 && hoursUntilDue > 0) {
          shouldEscalate = true;
          escalationReason = `High priority task due within 24 hours`;
        }
      }
      // Check if task has been in progress for too long (more than 7 days)
      else if (task.status === 'in_progress') {
        const daysInProgress = (now.getTime() - task.updated_at.getTime()) / (1000 * 60 * 60 * 24);
        if (daysInProgress > 7) {
          shouldEscalate = true;
          escalationReason = `Task has been in progress for ${Math.ceil(daysInProgress)} days without updates`;
        }
      }

      if (shouldEscalate) {
        // Create escalation
        const escalationInput: CreateEscalationInput = {
          task_id: task.id,
          reason: escalationReason,
          triggered_by_ai: true
        };

        const escalationResult = await db.insert(escalationsTable)
          .values({
            task_id: escalationInput.task_id,
            reason: escalationInput.reason,
            triggered_by_ai: escalationInput.triggered_by_ai
          })
          .returning()
          .execute();

        const escalation = escalationResult[0];
        escalations.push(escalation);

        // Update task status to escalated
        await db.update(tasksTable)
          .set({ 
            status: 'escalated',
            updated_at: now
          })
          .where(eq(tasksTable.id, task.id))
          .execute();

        // Create notification for the assignee
        const notificationInput: CreateNotificationInput = {
          user_id: task.assignee_id,
          title: 'Task Escalated',
          message: `Your task "${task.title}" has been escalated: ${escalationReason}`,
          channels: ['in_website', 'email'],
          trigger: 'escalation',
          task_id: task.id
        };

        await db.insert(notificationsTable)
          .values({
            user_id: notificationInput.user_id,
            title: notificationInput.title,
            message: notificationInput.message,
            channels: notificationInput.channels,
            trigger: notificationInput.trigger,
            task_id: notificationInput.task_id
          })
          .execute();

        // Also notify all admin users
        const adminUsers = await db.select()
          .from(usersTable)
          .where(eq(usersTable.role, 'admin'))
          .execute();

        for (const admin of adminUsers) {
          const adminNotificationInput: CreateNotificationInput = {
            user_id: admin.id,
            title: 'Task Escalation Alert',
            message: `Task "${task.title}" assigned to user ID ${task.assignee_id} has been escalated: ${escalationReason}`,
            channels: ['in_website', 'email'],
            trigger: 'escalation',
            task_id: task.id
          };

          await db.insert(notificationsTable)
            .values({
              user_id: adminNotificationInput.user_id,
              title: adminNotificationInput.title,
              message: adminNotificationInput.message,
              channels: adminNotificationInput.channels,
              trigger: adminNotificationInput.trigger,
              task_id: adminNotificationInput.task_id
            })
            .execute();
        }
      }
    }

    return escalations;
  } catch (error) {
    console.error('Task escalation monitoring failed:', error);
    throw error;
  }
}

export async function checkTaskDueDates(): Promise<void> {
  try {
    const now = new Date();
    const twentyFourHoursFromNow = new Date(now.getTime() + (24 * 60 * 60 * 1000));

    // Find tasks that are due within 24 hours and haven't been notified yet
    const conditions: SQL<unknown>[] = [
      // Task is not done
      inArray(tasksTable.status, ['todo', 'in_progress', 'under_review']),
      // Due date is within the next 24 hours
      gte(tasksTable.due_date, now),
      lt(tasksTable.due_date, twentyFourHoursFromNow),
      // No due date notification has been sent yet
      isNull(notificationsTable.id)
    ];

    const query = db.select()
      .from(tasksTable)
      .leftJoin(notificationsTable, and(
        eq(notificationsTable.task_id, tasksTable.id),
        eq(notificationsTable.trigger, 'due_date_approaching')
      ))
      .where(and(...conditions));

    const results = await query.execute();

    for (const result of results) {
      const task = result.tasks;
      const hoursUntilDue = Math.ceil((task.due_date.getTime() - now.getTime()) / (1000 * 60 * 60));

      // Create notification for the assignee
      const notificationInput: CreateNotificationInput = {
        user_id: task.assignee_id,
        title: 'Task Due Soon',
        message: `Your task "${task.title}" is due in ${hoursUntilDue} hour(s)`,
        channels: ['in_website', 'in_app'],
        trigger: 'due_date_approaching',
        task_id: task.id
      };

      await db.insert(notificationsTable)
        .values({
          user_id: notificationInput.user_id,
          title: notificationInput.title,
          message: notificationInput.message,
          channels: notificationInput.channels,
          trigger: notificationInput.trigger,
          task_id: notificationInput.task_id
        })
        .execute();
    }
  } catch (error) {
    console.error('Task due date checking failed:', error);
    throw error;
  }
}