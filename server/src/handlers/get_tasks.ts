import { db } from '../db';
import { tasksTable } from '../db/schema';
import { type Task, type TaskFilter } from '../schema';
import { eq, and, lt, type SQL } from 'drizzle-orm';

export const getTasks = async (filter?: TaskFilter): Promise<Task[]> => {
  try {
    // Build conditions array for filtering
    const conditions: SQL<unknown>[] = [];

    if (filter?.status) {
      conditions.push(eq(tasksTable.status, filter.status));
    }

    if (filter?.priority) {
      conditions.push(eq(tasksTable.priority, filter.priority));
    }

    if (filter?.assignee_id) {
      conditions.push(eq(tasksTable.assignee_id, filter.assignee_id));
    }

    if (filter?.overdue) {
      const now = new Date();
      conditions.push(lt(tasksTable.due_date, now));
    }

    // Build query based on whether conditions exist
    const query = conditions.length > 0
      ? db.select().from(tasksTable).where(conditions.length === 1 ? conditions[0] : and(...conditions))
      : db.select().from(tasksTable);

    // Execute query
    const results = await query.execute();

    // Return results (no numeric conversions needed for this schema)
    return results;
  } catch (error) {
    console.error('Failed to fetch tasks:', error);
    throw error;
  }
};