import { db } from '../db';
import { tasksTable } from '../db/schema';
import { eq } from 'drizzle-orm';
import { type Task } from '../schema';

export const getTaskById = async (id: number): Promise<Task | null> => {
  try {
    const results = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, id))
      .execute();

    if (results.length === 0) {
      return null;
    }

    const task = results[0];
    return {
      ...task,
      description: task.description || null // Ensure nullable field is properly handled
    };
  } catch (error) {
    console.error('Task retrieval failed:', error);
    throw error;
  }
};