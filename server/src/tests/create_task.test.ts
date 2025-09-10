import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { tasksTable, usersTable, notificationsTable } from '../db/schema';
import { type CreateTaskInput } from '../schema';
import { createTask } from '../handlers/create_task';
import { eq } from 'drizzle-orm';

describe('createTask', () => {
  let testUserId: number;

  beforeEach(async () => {
    await createDB();
    
    // Create a test user to assign tasks to
    const userResult = await db.insert(usersTable)
      .values({
        email: 'testuser@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    
    testUserId = userResult[0].id;
  });

  afterEach(resetDB);

  const testInput: CreateTaskInput = {
    title: 'Test Task',
    description: 'A task for testing',
    due_date: new Date('2024-12-31'),
    assignee_id: 0, // Will be set to testUserId in tests
    priority: 'medium',
    status: 'todo'
  };

  it('should create a task with all required fields', async () => {
    const input = { ...testInput, assignee_id: testUserId };
    const result = await createTask(input);

    expect(result.title).toEqual('Test Task');
    expect(result.description).toEqual('A task for testing');
    expect(result.due_date).toEqual(new Date('2024-12-31'));
    expect(result.assignee_id).toEqual(testUserId);
    expect(result.priority).toEqual('medium');
    expect(result.status).toEqual('todo');
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should save task to database', async () => {
    const input = { ...testInput, assignee_id: testUserId };
    const result = await createTask(input);

    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, result.id))
      .execute();

    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toEqual('Test Task');
    expect(tasks[0].description).toEqual('A task for testing');
    expect(tasks[0].assignee_id).toEqual(testUserId);
    expect(tasks[0].priority).toEqual('medium');
    expect(tasks[0].status).toEqual('todo');
    expect(tasks[0].created_at).toBeInstanceOf(Date);
    expect(tasks[0].updated_at).toBeInstanceOf(Date);
  });

  it('should create task assignment notification', async () => {
    const input = { ...testInput, assignee_id: testUserId };
    const result = await createTask(input);

    const notifications = await db.select()
      .from(notificationsTable)
      .where(eq(notificationsTable.task_id, result.id))
      .execute();

    expect(notifications).toHaveLength(1);
    expect(notifications[0].user_id).toEqual(testUserId);
    expect(notifications[0].title).toEqual('New Task Assigned');
    expect(notifications[0].message).toEqual('You have been assigned a new task: Test Task');
    expect(notifications[0].channels).toEqual(['in_website', 'email']);
    expect(notifications[0].trigger).toEqual('task_assigned');
    expect(notifications[0].task_id).toEqual(result.id);
  });

  it('should handle null description', async () => {
    const input = { 
      ...testInput, 
      assignee_id: testUserId,
      description: null 
    };
    const result = await createTask(input);

    expect(result.description).toBeNull();

    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, result.id))
      .execute();

    expect(tasks[0].description).toBeNull();
  });

  it('should use default status when provided', async () => {
    const input = { 
      ...testInput, 
      assignee_id: testUserId,
      status: 'in_progress' as const
    };
    const result = await createTask(input);

    expect(result.status).toEqual('in_progress');
  });

  it('should reject task creation for non-existent assignee', async () => {
    const input = { 
      ...testInput, 
      assignee_id: 99999 // Non-existent user ID
    };

    await expect(createTask(input)).rejects.toThrow(/User with ID 99999 does not exist/i);
  });

  it('should create tasks with different priorities', async () => {
    const highPriorityInput = { 
      ...testInput, 
      assignee_id: testUserId,
      priority: 'high' as const,
      title: 'High Priority Task'
    };
    
    const lowPriorityInput = { 
      ...testInput, 
      assignee_id: testUserId,
      priority: 'low' as const,
      title: 'Low Priority Task'
    };

    const highResult = await createTask(highPriorityInput);
    const lowResult = await createTask(lowPriorityInput);

    expect(highResult.priority).toEqual('high');
    expect(lowResult.priority).toEqual('low');
  });

  it('should handle future due dates', async () => {
    const futureDate = new Date('2025-06-15');
    const input = { 
      ...testInput, 
      assignee_id: testUserId,
      due_date: futureDate
    };
    
    const result = await createTask(input);

    expect(result.due_date).toEqual(futureDate);
  });

  it('should create notification with correct task title in message', async () => {
    const customTitle = 'Custom Task Title';
    const input = { 
      ...testInput, 
      assignee_id: testUserId,
      title: customTitle
    };
    
    const result = await createTask(input);

    const notifications = await db.select()
      .from(notificationsTable)
      .where(eq(notificationsTable.task_id, result.id))
      .execute();

    expect(notifications[0].message).toContain(customTitle);
  });
});