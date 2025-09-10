import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable } from '../db/schema';
import { getTaskById } from '../handlers/get_task_by_id';
import { type CreateUserInput, type CreateTaskInput } from '../schema';

describe('getTaskById', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return a task when it exists', async () => {
    // Create a user first (foreign key dependency)
    const userInput: CreateUserInput = {
      email: 'user@example.com',
      name: 'Test User',
      role: 'user'
    };

    const userResult = await db.insert(usersTable)
      .values(userInput)
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create a task
    const taskInput: CreateTaskInput = {
      title: 'Test Task',
      description: 'A task for testing',
      due_date: new Date('2024-12-31'),
      assignee_id: userId,
      priority: 'high',
      status: 'todo'
    };

    const taskResult = await db.insert(tasksTable)
      .values(taskInput)
      .returning()
      .execute();

    const taskId = taskResult[0].id;

    // Test the handler
    const result = await getTaskById(taskId);

    expect(result).toBeDefined();
    expect(result!.id).toEqual(taskId);
    expect(result!.title).toEqual('Test Task');
    expect(result!.description).toEqual('A task for testing');
    expect(result!.due_date).toBeInstanceOf(Date);
    expect(result!.assignee_id).toEqual(userId);
    expect(result!.priority).toEqual('high');
    expect(result!.status).toEqual('todo');
    expect(result!.created_at).toBeInstanceOf(Date);
    expect(result!.updated_at).toBeInstanceOf(Date);
  });

  it('should return null when task does not exist', async () => {
    const result = await getTaskById(999);
    expect(result).toBeNull();
  });

  it('should handle tasks with null description', async () => {
    // Create a user first
    const userInput: CreateUserInput = {
      email: 'user2@example.com',
      name: 'Test User 2',
      role: 'admin'
    };

    const userResult = await db.insert(usersTable)
      .values(userInput)
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create a task with null description
    const taskInput: CreateTaskInput = {
      title: 'Task without description',
      description: null,
      due_date: new Date('2024-06-15'),
      assignee_id: userId,
      priority: 'medium',
      status: 'in_progress'
    };

    const taskResult = await db.insert(tasksTable)
      .values(taskInput)
      .returning()
      .execute();

    const taskId = taskResult[0].id;

    // Test the handler
    const result = await getTaskById(taskId);

    expect(result).toBeDefined();
    expect(result!.id).toEqual(taskId);
    expect(result!.title).toEqual('Task without description');
    expect(result!.description).toBeNull();
    expect(result!.priority).toEqual('medium');
    expect(result!.status).toEqual('in_progress');
  });

  it('should handle different task statuses correctly', async () => {
    // Create a user first
    const userInput: CreateUserInput = {
      email: 'user3@example.com',
      name: 'Test User 3',
      role: 'user'
    };

    const userResult = await db.insert(usersTable)
      .values(userInput)
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create tasks with different statuses
    const taskStatuses = ['todo', 'in_progress', 'done', 'under_review', 'escalated'] as const;
    
    for (const status of taskStatuses) {
      const taskInput: CreateTaskInput = {
        title: `Task with ${status} status`,
        description: `Testing ${status} status`,
        due_date: new Date('2024-08-20'),
        assignee_id: userId,
        priority: 'low',
        status: status
      };

      const taskResult = await db.insert(tasksTable)
        .values(taskInput)
        .returning()
        .execute();

      const result = await getTaskById(taskResult[0].id);

      expect(result).toBeDefined();
      expect(result!.status).toEqual(status);
      expect(result!.title).toEqual(`Task with ${status} status`);
    }
  });

  it('should handle different task priorities correctly', async () => {
    // Create a user first
    const userInput: CreateUserInput = {
      email: 'user4@example.com',
      name: 'Test User 4',
      role: 'admin'
    };

    const userResult = await db.insert(usersTable)
      .values(userInput)
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Test different priorities
    const priorities = ['low', 'medium', 'high'] as const;
    
    for (const priority of priorities) {
      const taskInput: CreateTaskInput = {
        title: `${priority} priority task`,
        description: `Testing ${priority} priority`,
        due_date: new Date('2024-09-10'),
        assignee_id: userId,
        priority: priority,
        status: 'todo'
      };

      const taskResult = await db.insert(tasksTable)
        .values(taskInput)
        .returning()
        .execute();

      const result = await getTaskById(taskResult[0].id);

      expect(result).toBeDefined();
      expect(result!.priority).toEqual(priority);
      expect(result!.title).toEqual(`${priority} priority task`);
    }
  });

  it('should handle date fields correctly', async () => {
    // Create a user first
    const userInput: CreateUserInput = {
      email: 'date-test@example.com',
      name: 'Date Test User',
      role: 'user'
    };

    const userResult = await db.insert(usersTable)
      .values(userInput)
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create a task with specific date
    const dueDate = new Date('2024-12-25T10:30:00Z');
    const taskInput: CreateTaskInput = {
      title: 'Date Test Task',
      description: 'Testing date handling',
      due_date: dueDate,
      assignee_id: userId,
      priority: 'medium',
      status: 'todo'
    };

    const taskResult = await db.insert(tasksTable)
      .values(taskInput)
      .returning()
      .execute();

    const result = await getTaskById(taskResult[0].id);

    expect(result).toBeDefined();
    expect(result!.due_date).toBeInstanceOf(Date);
    expect(result!.created_at).toBeInstanceOf(Date);
    expect(result!.updated_at).toBeInstanceOf(Date);
    
    // Check that due_date matches what we set (allowing for timezone differences)
    expect(result!.due_date.getTime()).toEqual(dueDate.getTime());
  });
});