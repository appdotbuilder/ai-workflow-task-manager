import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable } from '../db/schema';
import { type TaskFilter } from '../schema';
import { getTasks } from '../handlers/get_tasks';

describe('getTasks', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return all tasks when no filter is provided', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'testuser@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create test tasks
    await db.insert(tasksTable)
      .values([
        {
          title: 'Task 1',
          description: 'First task',
          due_date: new Date('2024-01-15'),
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'Task 2',
          description: 'Second task',
          due_date: new Date('2024-01-20'),
          assignee_id: userId,
          priority: 'medium',
          status: 'in_progress'
        }
      ])
      .execute();

    const result = await getTasks();

    expect(result).toHaveLength(2);
    expect(result[0].title).toEqual('Task 1');
    expect(result[1].title).toEqual('Task 2');
  });

  it('should filter tasks by status', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'testuser@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create tasks with different statuses
    await db.insert(tasksTable)
      .values([
        {
          title: 'Todo Task',
          description: 'A todo task',
          due_date: new Date('2024-01-15'),
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'In Progress Task',
          description: 'A task in progress',
          due_date: new Date('2024-01-20'),
          assignee_id: userId,
          priority: 'medium',
          status: 'in_progress'
        },
        {
          title: 'Done Task',
          description: 'A completed task',
          due_date: new Date('2024-01-10'),
          assignee_id: userId,
          priority: 'low',
          status: 'done'
        }
      ])
      .execute();

    const filter: TaskFilter = { status: 'todo' };
    const result = await getTasks(filter);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Todo Task');
    expect(result[0].status).toEqual('todo');
  });

  it('should filter tasks by priority', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'testuser@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create tasks with different priorities
    await db.insert(tasksTable)
      .values([
        {
          title: 'High Priority Task',
          description: 'High priority task',
          due_date: new Date('2024-01-15'),
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'Medium Priority Task',
          description: 'Medium priority task',
          due_date: new Date('2024-01-20'),
          assignee_id: userId,
          priority: 'medium',
          status: 'todo'
        },
        {
          title: 'Low Priority Task',
          description: 'Low priority task',
          due_date: new Date('2024-01-25'),
          assignee_id: userId,
          priority: 'low',
          status: 'todo'
        }
      ])
      .execute();

    const filter: TaskFilter = { priority: 'high' };
    const result = await getTasks(filter);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('High Priority Task');
    expect(result[0].priority).toEqual('high');
  });

  it('should filter tasks by assignee_id', async () => {
    // Create test users
    const user1Result = await db.insert(usersTable)
      .values({
        email: 'user1@example.com',
        name: 'User One',
        role: 'user'
      })
      .returning()
      .execute();

    const user2Result = await db.insert(usersTable)
      .values({
        email: 'user2@example.com',
        name: 'User Two',
        role: 'user'
      })
      .returning()
      .execute();

    const user1Id = user1Result[0].id;
    const user2Id = user2Result[0].id;

    // Create tasks assigned to different users
    await db.insert(tasksTable)
      .values([
        {
          title: 'Task for User 1',
          description: 'Assigned to user 1',
          due_date: new Date('2024-01-15'),
          assignee_id: user1Id,
          priority: 'medium',
          status: 'todo'
        },
        {
          title: 'Task for User 2',
          description: 'Assigned to user 2',
          due_date: new Date('2024-01-20'),
          assignee_id: user2Id,
          priority: 'medium',
          status: 'todo'
        },
        {
          title: 'Another Task for User 1',
          description: 'Another task assigned to user 1',
          due_date: new Date('2024-01-25'),
          assignee_id: user1Id,
          priority: 'high',
          status: 'in_progress'
        }
      ])
      .execute();

    const filter: TaskFilter = { assignee_id: user1Id };
    const result = await getTasks(filter);

    expect(result).toHaveLength(2);
    result.forEach(task => {
      expect(task.assignee_id).toEqual(user1Id);
    });
  });

  it('should filter overdue tasks', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'testuser@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create tasks with past and future due dates
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 5); // 5 days ago

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 5); // 5 days from now

    await db.insert(tasksTable)
      .values([
        {
          title: 'Overdue Task',
          description: 'This task is overdue',
          due_date: pastDate,
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'Future Task',
          description: 'This task is not due yet',
          due_date: futureDate,
          assignee_id: userId,
          priority: 'medium',
          status: 'todo'
        }
      ])
      .execute();

    const filter: TaskFilter = { overdue: true };
    const result = await getTasks(filter);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Overdue Task');
    expect(result[0].due_date < new Date()).toBe(true);
  });

  it('should apply multiple filters correctly', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'testuser@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create various tasks
    await db.insert(tasksTable)
      .values([
        {
          title: 'High Priority Todo',
          description: 'High priority todo task',
          due_date: new Date('2024-12-15'),
          assignee_id: userId,
          priority: 'high',
          status: 'todo'
        },
        {
          title: 'High Priority In Progress',
          description: 'High priority in progress task',
          due_date: new Date('2024-12-20'),
          assignee_id: userId,
          priority: 'high',
          status: 'in_progress'
        },
        {
          title: 'Medium Priority Todo',
          description: 'Medium priority todo task',
          due_date: new Date('2024-12-25'),
          assignee_id: userId,
          priority: 'medium',
          status: 'todo'
        }
      ])
      .execute();

    const filter: TaskFilter = { 
      status: 'todo',
      priority: 'high'
    };
    const result = await getTasks(filter);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('High Priority Todo');
    expect(result[0].status).toEqual('todo');
    expect(result[0].priority).toEqual('high');
  });

  it('should return empty array when no tasks match filter', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'testuser@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create a task that won't match our filter
    await db.insert(tasksTable)
      .values({
        title: 'Test Task',
        description: 'A test task',
        due_date: new Date('2024-01-15'),
        assignee_id: userId,
        priority: 'low',
        status: 'done'
      })
      .execute();

    const filter: TaskFilter = { status: 'escalated' };
    const result = await getTasks(filter);

    expect(result).toHaveLength(0);
  });

  it('should return tasks with proper date objects', async () => {
    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'testuser@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create a test task
    await db.insert(tasksTable)
      .values({
        title: 'Date Test Task',
        description: 'Testing date handling',
        due_date: new Date('2024-01-15T10:30:00Z'),
        assignee_id: userId,
        priority: 'medium',
        status: 'todo'
      })
      .execute();

    const result = await getTasks();

    expect(result).toHaveLength(1);
    expect(result[0].due_date).toBeInstanceOf(Date);
    expect(result[0].created_at).toBeInstanceOf(Date);
    expect(result[0].updated_at).toBeInstanceOf(Date);
  });
});