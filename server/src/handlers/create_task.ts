import { db } from '../db';
import { tasksTable, usersTable, notificationsTable } from '../db/schema';
import { type CreateTaskInput, type Task } from '../schema';
import { eq } from 'drizzle-orm';

export const createTask = async (input: CreateTaskInput): Promise<Task> => {
  try {
    // Validate that the assignee exists
    const assignee = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, input.assignee_id))
      .execute();

    if (assignee.length === 0) {
      throw new Error(`User with ID ${input.assignee_id} does not exist`);
    }

    // Insert task record
    const result = await db.insert(tasksTable)
      .values({
        title: input.title,
        description: input.description,
        due_date: input.due_date,
        assignee_id: input.assignee_id,
        priority: input.priority,
        status: input.status
      })
      .returning()
      .execute();

    const task = result[0];

    // Create task assignment notification
    await db.insert(notificationsTable)
      .values({
        user_id: input.assignee_id,
        title: 'New Task Assigned',
        message: `You have been assigned a new task: ${input.title}`,
        channels: ['in_website', 'email'],
        trigger: 'task_assigned',
        task_id: task.id
      })
      .execute();

    return task;
  } catch (error) {
    console.error('Task creation failed:', error);
    throw error;
  }
};