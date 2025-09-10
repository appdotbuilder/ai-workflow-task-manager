import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable } from '../db/schema';
import { getTaskStatistics } from '../handlers/get_task_statistics';

describe('getTaskStatistics', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return empty statistics when no tasks exist', async () => {
    const result = await getTaskStatistics();

    expect(result.total_tasks).toBe(0);
    expect(result.completed_tasks).toBe(0);
    expect(result.overdue_tasks).toBe(0);
    expect(result.high_priority_tasks).toBe(0);
    expect(result.tasks_by_status).toEqual({});
    expect(result.tasks_by_priority).toEqual({});
  });

  it('should calculate basic task statistics correctly', async () => {
    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    const userId = userResult[0].id;

    // Create test tasks with different statuses and priorities
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    await db.insert(tasksTable)
      .values([
        {
          title: 'Task 1',
          description: 'Description 1',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'Task 2',
          description: 'Description 2',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'medium',
          status: 'in_progress'
        },
        {
          title: 'Task 3',
          description: 'Description 3',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'low',
          status: 'done'
        }
      ])
      .execute();

    const result = await getTaskStatistics();

    expect(result.total_tasks).toBe(3);
    expect(result.completed_tasks).toBe(1);
    expect(result.high_priority_tasks).toBe(1);
    expect(result.tasks_by_status).toEqual({
      'todo': 1,
      'in_progress': 1,
      'done': 1
    });
    expect(result.tasks_by_priority).toEqual({
      'high': 1,
      'medium': 1,
      'low': 1
    });
  });

  it('should correctly identify overdue tasks', async () => {
    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    const userId = userResult[0].id;

    // Create tasks with dates in the past (overdue) and future
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    await db.insert(tasksTable)
      .values([
        {
          title: 'Overdue Task 1',
          description: 'This is overdue',
          due_date: yesterday,
          assignee_id: userId,
          priority: 'high',
          status: 'todo' // Not done, so should be overdue
        },
        {
          title: 'Overdue Task 2',
          description: 'This is also overdue',
          due_date: yesterday,
          assignee_id: userId,
          priority: 'medium',
          status: 'in_progress' // Not done, so should be overdue
        },
        {
          title: 'Completed Overdue Task',
          description: 'This was overdue but completed',
          due_date: yesterday,
          assignee_id: userId,
          priority: 'low',
          status: 'done' // Done, so should NOT be overdue
        },
        {
          title: 'Future Task',
          description: 'This is not overdue',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'high',
          status: 'todo' // Future due date, so not overdue
        }
      ])
      .execute();

    const result = await getTaskStatistics();

    expect(result.total_tasks).toBe(4);
    expect(result.completed_tasks).toBe(1);
    expect(result.overdue_tasks).toBe(2); // Only the first two tasks
    expect(result.high_priority_tasks).toBe(2);
  });

  it('should handle all task statuses correctly', async () => {
    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    const userId = userResult[0].id;

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Create tasks with all possible statuses
    await db.insert(tasksTable)
      .values([
        {
          title: 'Todo Task',
          description: 'Todo description',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'low',
          status: 'todo'
        },
        {
          title: 'In Progress Task',
          description: 'In progress description',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'medium',
          status: 'in_progress'
        },
        {
          title: 'Done Task',
          description: 'Done description',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'high',
          status: 'done'
        },
        {
          title: 'Under Review Task',
          description: 'Under review description',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'low',
          status: 'under_review'
        },
        {
          title: 'Escalated Task',
          description: 'Escalated description',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'high',
          status: 'escalated'
        }
      ])
      .execute();

    const result = await getTaskStatistics();

    expect(result.total_tasks).toBe(5);
    expect(result.completed_tasks).toBe(1); // Only 'done' status
    expect(result.high_priority_tasks).toBe(2);
    expect(result.tasks_by_status).toEqual({
      'todo': 1,
      'in_progress': 1,
      'done': 1,
      'under_review': 1,
      'escalated': 1
    });
    expect(result.tasks_by_priority).toEqual({
      'low': 2,
      'medium': 1,
      'high': 2
    });
  });

  it('should handle multiple tasks with same status and priority', async () => {
    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    const userId = userResult[0].id;

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Create multiple tasks with same status and priority
    await db.insert(tasksTable)
      .values([
        {
          title: 'High Priority Task 1',
          description: 'Description 1',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'High Priority Task 2',
          description: 'Description 2',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'High Priority Task 3',
          description: 'Description 3',
          due_date: tomorrow,
          assignee_id: userId,
          priority: 'high',
          status: 'done'
        }
      ])
      .execute();

    const result = await getTaskStatistics();

    expect(result.total_tasks).toBe(3);
    expect(result.completed_tasks).toBe(1);
    expect(result.high_priority_tasks).toBe(3);
    expect(result.tasks_by_status).toEqual({
      'todo': 2,
      'done': 1
    });
    expect(result.tasks_by_priority).toEqual({
      'high': 3
    });
  });
});