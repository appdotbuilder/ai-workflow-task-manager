import { db } from '../db';
import { tasksTable } from '../db/schema';
import { type Task, type TaskFilter } from '../schema';
import { eq, and, lt, SQL } from 'drizzle-orm';

export async function getUserTasks(userId: number, filter?: TaskFilter): Promise<Task[]> {
  try {
    // Build conditions array starting with user filter
    const conditions: SQL<unknown>[] = [eq(tasksTable.assignee_id, userId)];

    // Apply optional filters
    if (filter?.status) {
      conditions.push(eq(tasksTable.status, filter.status));
    }

    if (filter?.priority) {
      conditions.push(eq(tasksTable.priority, filter.priority));
    }

    // Handle overdue filter - tasks where due_date is in the past
    if (filter?.overdue) {
      const now = new Date();
      conditions.push(lt(tasksTable.due_date, now));
    }

    // Build query with all conditions
    const results = await db.select()
      .from(tasksTable)
      .where(and(...conditions))
      .execute();

    // Return results - no numeric conversions needed for this table
    return results;
  } catch (error) {
    console.error('Failed to fetch user tasks:', error);
    throw error;
  }
}