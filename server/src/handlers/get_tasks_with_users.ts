import { db } from '../db';
import { tasksTable, usersTable } from '../db/schema';
import { type TaskWithUser, type TaskFilter } from '../schema';
import { eq, and, lt, type SQL } from 'drizzle-orm';

export async function getTasksWithUsers(filter?: TaskFilter): Promise<TaskWithUser[]> {
  try {
    // Start with the base query that joins tasks with users
    const baseQuery = db.select()
      .from(tasksTable)
      .innerJoin(usersTable, eq(tasksTable.assignee_id, usersTable.id));

    // Build conditions array for filtering
    const conditions: SQL<unknown>[] = [];

    if (filter) {
      if (filter.status) {
        conditions.push(eq(tasksTable.status, filter.status));
      }

      if (filter.priority) {
        conditions.push(eq(tasksTable.priority, filter.priority));
      }

      if (filter.assignee_id) {
        conditions.push(eq(tasksTable.assignee_id, filter.assignee_id));
      }

      if (filter.overdue) {
        const now = new Date();
        conditions.push(lt(tasksTable.due_date, now));
      }
    }

    // Apply where clause if we have conditions, otherwise use base query
    const query = conditions.length > 0 
      ? baseQuery.where(conditions.length === 1 ? conditions[0] : and(...conditions))
      : baseQuery;

    const results = await query.execute();

    // Transform the joined results to match TaskWithUser schema
    return results.map(result => ({
      id: result.tasks.id,
      title: result.tasks.title,
      description: result.tasks.description,
      due_date: result.tasks.due_date,
      assignee_id: result.tasks.assignee_id,
      priority: result.tasks.priority,
      status: result.tasks.status,
      created_at: result.tasks.created_at,
      updated_at: result.tasks.updated_at,
      assignee: {
        id: result.users.id,
        email: result.users.email,
        name: result.users.name,
        role: result.users.role,
        created_at: result.users.created_at,
        updated_at: result.users.updated_at
      }
    }));
  } catch (error) {
    console.error('Failed to fetch tasks with users:', error);
    throw error;
  }
}