import { db } from '../db';
import { tasksTable } from '../db/schema';
import { type Task, type TaskPriority } from '../schema';
import { eq } from 'drizzle-orm';

export async function getTasksByPriority(priority: TaskPriority): Promise<Task[]> {
  try {
    const results = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.priority, priority))
      .execute();

    return results;
  } catch (error) {
    console.error('Failed to fetch tasks by priority:', error);
    throw error;
  }
}