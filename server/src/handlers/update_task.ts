import { db } from '../db';
import { tasksTable, usersTable, notificationsTable } from '../db/schema';
import { type UpdateTaskInput, type Task } from '../schema';
import { eq, and } from 'drizzle-orm';

export const updateTask = async (input: UpdateTaskInput): Promise<Task> => {
  try {
    // First, verify the task exists
    const existingTask = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, input.id))
      .execute();

    if (existingTask.length === 0) {
      throw new Error(`Task with id ${input.id} not found`);
    }

    const currentTask = existingTask[0];

    // If assignee_id is being changed, verify the new assignee exists
    if (input.assignee_id !== undefined && input.assignee_id !== currentTask.assignee_id) {
      const assigneeExists = await db.select()
        .from(usersTable)
        .where(eq(usersTable.id, input.assignee_id))
        .execute();

      if (assigneeExists.length === 0) {
        throw new Error(`User with id ${input.assignee_id} not found`);
      }
    }

    // Build update object with only provided fields
    const updateData: Partial<typeof tasksTable.$inferInsert> = {
      updated_at: new Date()
    };

    if (input.title !== undefined) updateData.title = input.title;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.due_date !== undefined) updateData.due_date = input.due_date;
    if (input.assignee_id !== undefined) updateData.assignee_id = input.assignee_id;
    if (input.priority !== undefined) updateData.priority = input.priority;
    if (input.status !== undefined) updateData.status = input.status;

    // Update the task
    const result = await db.update(tasksTable)
      .set(updateData)
      .where(eq(tasksTable.id, input.id))
      .returning()
      .execute();

    const updatedTask = result[0];

    // Create notification if status changed to 'in_progress' or 'done'
    const statusChanged = input.status !== undefined && input.status !== currentTask.status;
    if (statusChanged && (input.status === 'in_progress' || input.status === 'done')) {
      let notificationTrigger: 'task_assigned' | 'task_submitted' | 'due_date_approaching' | 'escalation';
      let notificationMessage: string;

      if (input.status === 'in_progress') {
        notificationTrigger = 'task_assigned';
        notificationMessage = `Task "${updatedTask.title}" has been started and is now in progress.`;
      } else {
        notificationTrigger = 'task_submitted';
        notificationMessage = `Task "${updatedTask.title}" has been completed and submitted for review.`;
      }

      // Create notification for the assignee
      await db.insert(notificationsTable)
        .values({
          user_id: updatedTask.assignee_id,
          title: 'Task Status Update',
          message: notificationMessage,
          channels: ['in_website', 'in_app'],
          trigger: notificationTrigger,
          task_id: updatedTask.id
        })
        .execute();
    }

    return updatedTask;
  } catch (error) {
    console.error('Task update failed:', error);
    throw error;
  }
};