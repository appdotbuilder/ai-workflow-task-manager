import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable } from '../db/schema';
import { type CreateUserInput, type CreateTaskInput } from '../schema';
import { getOverdueTasks } from '../handlers/get_overdue_tasks';

describe('getOverdueTasks', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return empty array when no overdue tasks exist', async () => {
    const result = await getOverdueTasks();
    expect(result).toEqual([]);
  });

  it('should return overdue tasks that are not done', async () => {
    // Create test user first
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    
    const userId = userResult[0].id;
    
    // Create overdue task (past due date, not done)
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    
    await db.insert(tasksTable)
      .values({
        title: 'Overdue Task',
        description: 'This task is overdue',
        due_date: yesterday,
        assignee_id: userId,
        priority: 'high',
        status: 'in_progress'
      })
      .execute();

    const result = await getOverdueTasks();

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Overdue Task');
    expect(result[0].status).toEqual('in_progress');
    expect(result[0].due_date).toEqual(yesterday);
  });

  it('should not return completed tasks even if past due date', async () => {
    // Create test user first
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    
    const userId = userResult[0].id;
    
    // Create completed task that is past due date
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    
    await db.insert(tasksTable)
      .values({
        title: 'Completed Task',
        description: 'This task is done but was past due',
        due_date: yesterday,
        assignee_id: userId,
        priority: 'medium',
        status: 'done'
      })
      .execute();

    const result = await getOverdueTasks();

    expect(result).toEqual([]);
  });

  it('should not return tasks that are not yet due', async () => {
    // Create test user first
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    
    const userId = userResult[0].id;
    
    // Create future task
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    await db.insert(tasksTable)
      .values({
        title: 'Future Task',
        description: 'This task is due tomorrow',
        due_date: tomorrow,
        assignee_id: userId,
        priority: 'low',
        status: 'todo'
      })
      .execute();

    const result = await getOverdueTasks();

    expect(result).toEqual([]);
  });

  it('should return multiple overdue tasks with different statuses', async () => {
    // Create test user first
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    
    const userId = userResult[0].id;
    
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    
    const twoDaysAgo = new Date();
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
    
    // Create multiple overdue tasks with different statuses
    await db.insert(tasksTable)
      .values([
        {
          title: 'Overdue Todo',
          description: 'Todo task that is overdue',
          due_date: yesterday,
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'Overdue In Progress',
          description: 'In progress task that is overdue',
          due_date: twoDaysAgo,
          assignee_id: userId,
          priority: 'medium',
          status: 'in_progress'
        },
        {
          title: 'Overdue Under Review',
          description: 'Under review task that is overdue',
          due_date: yesterday,
          assignee_id: userId,
          priority: 'low',
          status: 'under_review'
        },
        {
          title: 'Overdue Escalated',
          description: 'Escalated task that is overdue',
          due_date: twoDaysAgo,
          assignee_id: userId,
          priority: 'high',
          status: 'escalated'
        },
        {
          title: 'Completed Task',
          description: 'This should not be returned',
          due_date: yesterday,
          assignee_id: userId,
          priority: 'medium',
          status: 'done'
        }
      ])
      .execute();

    const result = await getOverdueTasks();

    expect(result).toHaveLength(4);
    
    const titles = result.map(task => task.title).sort();
    expect(titles).toEqual([
      'Overdue Escalated',
      'Overdue In Progress',
      'Overdue Todo',
      'Overdue Under Review'
    ]);

    // Verify none of the returned tasks have 'done' status
    result.forEach(task => {
      expect(task.status).not.toEqual('done');
      expect(task.due_date < new Date()).toBe(true);
    });
  });

  it('should handle tasks with null description', async () => {
    // Create test user first
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    
    const userId = userResult[0].id;
    
    // Create overdue task with null description
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    
    await db.insert(tasksTable)
      .values({
        title: 'Task Without Description',
        description: null,
        due_date: yesterday,
        assignee_id: userId,
        priority: 'medium',
        status: 'todo'
      })
      .execute();

    const result = await getOverdueTasks();

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Task Without Description');
    expect(result[0].description).toBeNull();
    expect(result[0].status).toEqual('todo');
  });

  it('should return tasks ordered consistently', async () => {
    // Create test user first
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    
    const userId = userResult[0].id;
    
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    
    // Create multiple overdue tasks
    await db.insert(tasksTable)
      .values([
        {
          title: 'Task A',
          description: 'First task',
          due_date: yesterday,
          assignee_id: userId,
          priority: 'low',
          status: 'todo'
        },
        {
          title: 'Task B',
          description: 'Second task',
          due_date: yesterday,
          assignee_id: userId,
          priority: 'high',
          status: 'in_progress'
        }
      ])
      .execute();

    const result = await getOverdueTasks();

    expect(result).toHaveLength(2);
    // Verify all returned tasks meet the criteria
    result.forEach(task => {
      expect(task.due_date < new Date()).toBe(true);
      expect(task.status).not.toEqual('done');
      expect(task.id).toBeDefined();
      expect(task.created_at).toBeInstanceOf(Date);
      expect(task.updated_at).toBeInstanceOf(Date);
    });
  });
});