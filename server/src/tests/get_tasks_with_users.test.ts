import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable } from '../db/schema';
import { type CreateUserInput, type CreateTaskInput, type TaskFilter } from '../schema';
import { getTasksWithUsers } from '../handlers/get_tasks_with_users';

describe('getTasksWithUsers', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  const testUser1: CreateUserInput = {
    email: 'user1@test.com',
    name: 'Test User 1',
    role: 'user'
  };

  const testUser2: CreateUserInput = {
    email: 'user2@test.com',
    name: 'Test User 2',
    role: 'admin'
  };

  it('should return tasks with user information', async () => {
    // Create test users
    const users = await db.insert(usersTable)
      .values([testUser1, testUser2])
      .returning()
      .execute();

    const user1 = users[0];
    const user2 = users[1];

    // Create test tasks
    const testTask1: CreateTaskInput = {
      title: 'Task 1',
      description: 'First test task',
      due_date: new Date('2024-12-31'),
      assignee_id: user1.id,
      priority: 'high',
      status: 'todo'
    };

    const testTask2: CreateTaskInput = {
      title: 'Task 2',
      description: 'Second test task',
      due_date: new Date('2024-12-30'),
      assignee_id: user2.id,
      priority: 'medium',
      status: 'in_progress'
    };

    await db.insert(tasksTable)
      .values([testTask1, testTask2])
      .returning()
      .execute();

    // Get tasks with users
    const result = await getTasksWithUsers();

    expect(result).toHaveLength(2);

    // Verify first task with user
    const taskWithUser1 = result.find(t => t.title === 'Task 1');
    expect(taskWithUser1).toBeDefined();
    expect(taskWithUser1?.assignee.name).toEqual('Test User 1');
    expect(taskWithUser1?.assignee.email).toEqual('user1@test.com');
    expect(taskWithUser1?.assignee.role).toEqual('user');
    expect(taskWithUser1?.priority).toEqual('high');
    expect(taskWithUser1?.status).toEqual('todo');

    // Verify second task with user
    const taskWithUser2 = result.find(t => t.title === 'Task 2');
    expect(taskWithUser2).toBeDefined();
    expect(taskWithUser2?.assignee.name).toEqual('Test User 2');
    expect(taskWithUser2?.assignee.email).toEqual('user2@test.com');
    expect(taskWithUser2?.assignee.role).toEqual('admin');
    expect(taskWithUser2?.priority).toEqual('medium');
    expect(taskWithUser2?.status).toEqual('in_progress');
  });

  it('should filter by status', async () => {
    // Create test user
    const user = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    // Create tasks with different statuses
    const tasks = [
      {
        title: 'Todo Task',
        description: 'Task in todo status',
        due_date: new Date('2024-12-31'),
        assignee_id: user[0].id,
        priority: 'high' as const,
        status: 'todo' as const
      },
      {
        title: 'In Progress Task',
        description: 'Task in progress',
        due_date: new Date('2024-12-30'),
        assignee_id: user[0].id,
        priority: 'medium' as const,
        status: 'in_progress' as const
      },
      {
        title: 'Done Task',
        description: 'Completed task',
        due_date: new Date('2024-12-29'),
        assignee_id: user[0].id,
        priority: 'low' as const,
        status: 'done' as const
      }
    ];

    await db.insert(tasksTable).values(tasks).execute();

    // Filter by status
    const filter: TaskFilter = { status: 'todo' };
    const result = await getTasksWithUsers(filter);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Todo Task');
    expect(result[0].status).toEqual('todo');
    expect(result[0].assignee.name).toEqual('Test User 1');
  });

  it('should filter by priority', async () => {
    // Create test user
    const user = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    // Create tasks with different priorities
    const tasks = [
      {
        title: 'High Priority Task',
        description: 'Urgent task',
        due_date: new Date('2024-12-31'),
        assignee_id: user[0].id,
        priority: 'high' as const,
        status: 'todo' as const
      },
      {
        title: 'Medium Priority Task',
        description: 'Normal task',
        due_date: new Date('2024-12-30'),
        assignee_id: user[0].id,
        priority: 'medium' as const,
        status: 'todo' as const
      }
    ];

    await db.insert(tasksTable).values(tasks).execute();

    // Filter by priority
    const filter: TaskFilter = { priority: 'high' };
    const result = await getTasksWithUsers(filter);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('High Priority Task');
    expect(result[0].priority).toEqual('high');
  });

  it('should filter by assignee_id', async () => {
    // Create test users
    const users = await db.insert(usersTable)
      .values([testUser1, testUser2])
      .returning()
      .execute();

    const user1 = users[0];
    const user2 = users[1];

    // Create tasks for different users
    const tasks = [
      {
        title: 'User 1 Task',
        description: 'Task for user 1',
        due_date: new Date('2024-12-31'),
        assignee_id: user1.id,
        priority: 'high' as const,
        status: 'todo' as const
      },
      {
        title: 'User 2 Task',
        description: 'Task for user 2',
        due_date: new Date('2024-12-30'),
        assignee_id: user2.id,
        priority: 'medium' as const,
        status: 'todo' as const
      }
    ];

    await db.insert(tasksTable).values(tasks).execute();

    // Filter by assignee_id
    const filter: TaskFilter = { assignee_id: user1.id };
    const result = await getTasksWithUsers(filter);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('User 1 Task');
    expect(result[0].assignee.name).toEqual('Test User 1');
    expect(result[0].assignee_id).toEqual(user1.id);
  });

  it('should filter by overdue tasks', async () => {
    // Create test user
    const user = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    const now = new Date();
    const pastDate = new Date(now.getTime() - 24 * 60 * 60 * 1000); // Yesterday
    const futureDate = new Date(now.getTime() + 24 * 60 * 60 * 1000); // Tomorrow

    // Create tasks with different due dates
    const tasks = [
      {
        title: 'Overdue Task',
        description: 'This task is overdue',
        due_date: pastDate,
        assignee_id: user[0].id,
        priority: 'high' as const,
        status: 'todo' as const
      },
      {
        title: 'Future Task',
        description: 'This task is not overdue',
        due_date: futureDate,
        assignee_id: user[0].id,
        priority: 'medium' as const,
        status: 'todo' as const
      }
    ];

    await db.insert(tasksTable).values(tasks).execute();

    // Filter by overdue tasks
    const filter: TaskFilter = { overdue: true };
    const result = await getTasksWithUsers(filter);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Overdue Task');
    expect(result[0].due_date < now).toBe(true);
  });

  it('should apply multiple filters', async () => {
    // Create test user
    const user = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000); // Yesterday

    // Create tasks with various properties
    const tasks = [
      {
        title: 'Overdue High Priority Task',
        description: 'Overdue and high priority',
        due_date: pastDate,
        assignee_id: user[0].id,
        priority: 'high' as const,
        status: 'todo' as const
      },
      {
        title: 'Overdue Medium Priority Task',
        description: 'Overdue but medium priority',
        due_date: pastDate,
        assignee_id: user[0].id,
        priority: 'medium' as const,
        status: 'todo' as const
      },
      {
        title: 'Future High Priority Task',
        description: 'High priority but not overdue',
        due_date: new Date(Date.now() + 24 * 60 * 60 * 1000),
        assignee_id: user[0].id,
        priority: 'high' as const,
        status: 'todo' as const
      }
    ];

    await db.insert(tasksTable).values(tasks).execute();

    // Filter by both overdue and high priority
    const filter: TaskFilter = { overdue: true, priority: 'high' };
    const result = await getTasksWithUsers(filter);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Overdue High Priority Task');
    expect(result[0].priority).toEqual('high');
    expect(result[0].due_date < new Date()).toBe(true);
  });

  it('should return empty array when no tasks match filter', async () => {
    // Create test user
    const user = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    // Create a task that won't match our filter
    const task = {
      title: 'Medium Priority Task',
      description: 'Task that will not match',
      due_date: new Date('2024-12-31'),
      assignee_id: user[0].id,
      priority: 'medium' as const,
      status: 'todo' as const
    };

    await db.insert(tasksTable).values(task).execute();

    // Filter for high priority tasks (none exist)
    const filter: TaskFilter = { priority: 'high' };
    const result = await getTasksWithUsers(filter);

    expect(result).toHaveLength(0);
  });

  it('should return empty array when no tasks exist', async () => {
    const result = await getTasksWithUsers();
    expect(result).toHaveLength(0);
  });
});