import { db } from '../db';
import { tasksTable } from '../db/schema';
import { count, eq, sql, lt } from 'drizzle-orm';

interface TaskStatistics {
  total_tasks: number;
  completed_tasks: number;
  overdue_tasks: number;
  high_priority_tasks: number;
  tasks_by_status: Record<string, number>;
  tasks_by_priority: Record<string, number>;
}

export async function getTaskStatistics(): Promise<TaskStatistics> {
  try {
    // Get total task count
    const totalResult = await db.select({ count: count() })
      .from(tasksTable)
      .execute();
    const total_tasks = totalResult[0].count;

    // Get completed tasks count
    const completedResult = await db.select({ count: count() })
      .from(tasksTable)
      .where(eq(tasksTable.status, 'done'))
      .execute();
    const completed_tasks = completedResult[0].count;

    // Get overdue tasks count (due_date < now and not done)
    const now = new Date();
    const overdueResult = await db.select({ count: count() })
      .from(tasksTable)
      .where(sql`${tasksTable.due_date} < ${now} AND ${tasksTable.status} != 'done'`)
      .execute();
    const overdue_tasks = overdueResult[0].count;

    // Get high priority tasks count
    const highPriorityResult = await db.select({ count: count() })
      .from(tasksTable)
      .where(eq(tasksTable.priority, 'high'))
      .execute();
    const high_priority_tasks = highPriorityResult[0].count;

    // Get tasks grouped by status
    const statusResult = await db.select({
      status: tasksTable.status,
      count: count()
    })
      .from(tasksTable)
      .groupBy(tasksTable.status)
      .execute();

    const tasks_by_status: Record<string, number> = {};
    statusResult.forEach(row => {
      tasks_by_status[row.status] = row.count;
    });

    // Get tasks grouped by priority
    const priorityResult = await db.select({
      priority: tasksTable.priority,
      count: count()
    })
      .from(tasksTable)
      .groupBy(tasksTable.priority)
      .execute();

    const tasks_by_priority: Record<string, number> = {};
    priorityResult.forEach(row => {
      tasks_by_priority[row.priority] = row.count;
    });

    return {
      total_tasks,
      completed_tasks,
      overdue_tasks,
      high_priority_tasks,
      tasks_by_status,
      tasks_by_priority
    };
  } catch (error) {
    console.error('Task statistics retrieval failed:', error);
    throw error;
  }
}