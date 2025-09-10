import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable } from '../db/schema';
import { type TaskPriority } from '../schema';
import { getTasksByPriority } from '../handlers/get_tasks_by_priority';

describe('getTasksByPriority', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return tasks with the specified priority', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 7);

    // Create tasks with different priorities
    await db.insert(tasksTable)
      .values([
        {
          title: 'High Priority Task',
          description: 'Urgent task',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'Medium Priority Task',
          description: 'Normal task',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'medium',
          status: 'in_progress'
        },
        {
          title: 'Another High Priority Task',
          description: 'Another urgent task',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'high',
          status: 'done'
        },
        {
          title: 'Low Priority Task',
          description: 'Low importance task',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'low',
          status: 'todo'
        }
      ])
      .execute();

    // Test fetching high priority tasks
    const highPriorityTasks = await getTasksByPriority('high');

    expect(highPriorityTasks).toHaveLength(2);
    highPriorityTasks.forEach(task => {
      expect(task.priority).toEqual('high');
      expect(task.assignee_id).toEqual(userId);
      expect(task.created_at).toBeInstanceOf(Date);
      expect(task.updated_at).toBeInstanceOf(Date);
      expect(task.due_date).toBeInstanceOf(Date);
    });

    // Verify specific task titles
    const taskTitles = highPriorityTasks.map(task => task.title);
    expect(taskTitles).toContain('High Priority Task');
    expect(taskTitles).toContain('Another High Priority Task');
  });

  it('should return medium priority tasks correctly', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 7);

    // Create tasks with different priorities
    await db.insert(tasksTable)
      .values([
        {
          title: 'Medium Task 1',
          description: 'Medium priority task',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'medium',
          status: 'todo'
        },
        {
          title: 'High Priority Task',
          description: 'High priority task',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'Medium Task 2',
          description: 'Another medium priority task',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'medium',
          status: 'in_progress'
        }
      ])
      .execute();

    const mediumPriorityTasks = await getTasksByPriority('medium');

    expect(mediumPriorityTasks).toHaveLength(2);
    mediumPriorityTasks.forEach(task => {
      expect(task.priority).toEqual('medium');
    });

    const taskTitles = mediumPriorityTasks.map(task => task.title);
    expect(taskTitles).toContain('Medium Task 1');
    expect(taskTitles).toContain('Medium Task 2');
  });

  it('should return low priority tasks correctly', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 7);

    // Create only low priority tasks
    await db.insert(tasksTable)
      .values([
        {
          title: 'Low Priority Task 1',
          description: 'Low importance',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'low',
          status: 'todo'
        },
        {
          title: 'Low Priority Task 2',
          description: 'Another low importance',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'low',
          status: 'done'
        }
      ])
      .execute();

    const lowPriorityTasks = await getTasksByPriority('low');

    expect(lowPriorityTasks).toHaveLength(2);
    lowPriorityTasks.forEach(task => {
      expect(task.priority).toEqual('low');
      expect(task.id).toBeDefined();
      expect(task.title).toBeDefined();
      expect(task.created_at).toBeInstanceOf(Date);
    });
  });

  it('should return empty array when no tasks exist for the specified priority', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 7);

    // Create only medium priority tasks
    await db.insert(tasksTable)
      .values({
        title: 'Medium Priority Task',
        description: 'Only medium task',
        due_date: dueDate,
        assignee_id: userId,
        priority: 'medium',
        status: 'todo'
      })
      .execute();

    // Search for high priority tasks (should be empty)
    const highPriorityTasks = await getTasksByPriority('high');

    expect(highPriorityTasks).toHaveLength(0);
    expect(highPriorityTasks).toEqual([]);
  });

  it('should return empty array when no tasks exist at all', async () => {
    // Don't create any tasks

    const tasks = await getTasksByPriority('high');

    expect(tasks).toHaveLength(0);
    expect(tasks).toEqual([]);
  });

  it('should handle all priority levels correctly', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'admin'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 3);

    // Create one task for each priority level
    await db.insert(tasksTable)
      .values([
        {
          title: 'High Priority Task',
          description: 'Critical task',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'high',
          status: 'escalated'
        },
        {
          title: 'Medium Priority Task',
          description: 'Regular task',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'medium',
          status: 'under_review'
        },
        {
          title: 'Low Priority Task',
          description: 'Nice to have task',
          due_date: dueDate,
          assignee_id: userId,
          priority: 'low',
          status: 'todo'
        }
      ])
      .execute();

    // Test each priority level
    const priorities: TaskPriority[] = ['high', 'medium', 'low'];
    
    for (const priority of priorities) {
      const tasks = await getTasksByPriority(priority);
      
      expect(tasks).toHaveLength(1);
      expect(tasks[0].priority).toEqual(priority);
      expect(tasks[0].assignee_id).toEqual(userId);
    }
  });
});