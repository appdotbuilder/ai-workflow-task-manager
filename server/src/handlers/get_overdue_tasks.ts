import { db } from '../db';
import { tasksTable } from '../db/schema';
import { type Task } from '../schema';
import { lt, ne, and } from 'drizzle-orm';

export async function getOverdueTasks(): Promise<Task[]> {
  try {
    const now = new Date();
    
    // Query tasks that are overdue and not completed
    const results = await db.select()
      .from(tasksTable)
      .where(
        and(
          lt(tasksTable.due_date, now), // due_date < current timestamp
          ne(tasksTable.status, 'done') // status is not 'done'
        )
      )
      .execute();

    return results;
  } catch (error) {
    console.error('Failed to fetch overdue tasks:', error);
    throw error;
  }
}