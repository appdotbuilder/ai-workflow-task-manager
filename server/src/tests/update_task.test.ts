import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { tasksTable, usersTable, notificationsTable } from '../db/schema';
import { type UpdateTaskInput } from '../schema';
import { updateTask } from '../handlers/update_task';
import { eq } from 'drizzle-orm';

describe('updateTask', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUser: { id: number };
  let testUser2: { id: number };
  let testTask: { id: number };

  beforeEach(async () => {
    // Create test users
    const users = await db.insert(usersTable)
      .values([
        {
          email: 'test@example.com',
          name: 'Test User',
          role: 'user'
        },
        {
          email: 'admin@example.com',
          name: 'Admin User',
          role: 'admin'
        }
      ])
      .returning()
      .execute();

    testUser = users[0];
    testUser2 = users[1];

    // Create test task
    const tasks = await db.insert(tasksTable)
      .values({
        title: 'Original Task',
        description: 'Original description',
        due_date: new Date('2024-12-31'),
        assignee_id: testUser.id,
        priority: 'medium',
        status: 'todo'
      })
      .returning()
      .execute();

    testTask = tasks[0];
  });

  it('should update basic task fields', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      title: 'Updated Task Title',
      description: 'Updated description',
      priority: 'high'
    };

    const result = await updateTask(input);

    expect(result.title).toEqual('Updated Task Title');
    expect(result.description).toEqual('Updated description');
    expect(result.priority).toEqual('high');
    expect(result.status).toEqual('todo'); // Should remain unchanged
    expect(result.assignee_id).toEqual(testUser.id); // Should remain unchanged
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update task status', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      status: 'in_progress'
    };

    const result = await updateTask(input);

    expect(result.status).toEqual('in_progress');
    expect(result.title).toEqual('Original Task'); // Should remain unchanged
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update assignee_id to valid user', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      assignee_id: testUser2.id
    };

    const result = await updateTask(input);

    expect(result.assignee_id).toEqual(testUser2.id);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update due_date', async () => {
    const newDueDate = new Date('2025-01-15');
    const input: UpdateTaskInput = {
      id: testTask.id,
      due_date: newDueDate
    };

    const result = await updateTask(input);

    expect(result.due_date).toEqual(newDueDate);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update multiple fields at once', async () => {
    const newDueDate = new Date('2025-02-01');
    const input: UpdateTaskInput = {
      id: testTask.id,
      title: 'Multi-Update Task',
      description: 'Multi-update description',
      due_date: newDueDate,
      assignee_id: testUser2.id,
      priority: 'low',
      status: 'in_progress'
    };

    const result = await updateTask(input);

    expect(result.title).toEqual('Multi-Update Task');
    expect(result.description).toEqual('Multi-update description');
    expect(result.due_date).toEqual(newDueDate);
    expect(result.assignee_id).toEqual(testUser2.id);
    expect(result.priority).toEqual('low');
    expect(result.status).toEqual('in_progress');
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should create notification when status changes to in_progress', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      status: 'in_progress'
    };

    await updateTask(input);

    // Check notification was created
    const notifications = await db.select()
      .from(notificationsTable)
      .where(eq(notificationsTable.task_id, testTask.id))
      .execute();

    expect(notifications).toHaveLength(1);
    expect(notifications[0].user_id).toEqual(testUser.id);
    expect(notifications[0].title).toEqual('Task Status Update');
    expect(notifications[0].message).toMatch(/started and is now in progress/);
    expect(notifications[0].trigger).toEqual('task_assigned');
    expect(notifications[0].channels).toEqual(['in_website', 'in_app']);
  });

  it('should create notification when status changes to done', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      status: 'done'
    };

    await updateTask(input);

    // Check notification was created
    const notifications = await db.select()
      .from(notificationsTable)
      .where(eq(notificationsTable.task_id, testTask.id))
      .execute();

    expect(notifications).toHaveLength(1);
    expect(notifications[0].user_id).toEqual(testUser.id);
    expect(notifications[0].title).toEqual('Task Status Update');
    expect(notifications[0].message).toMatch(/completed and submitted for review/);
    expect(notifications[0].trigger).toEqual('task_submitted');
    expect(notifications[0].channels).toEqual(['in_website', 'in_app']);
  });

  it('should not create notification when status changes to other values', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      status: 'under_review'
    };

    await updateTask(input);

    // Check no notification was created
    const notifications = await db.select()
      .from(notificationsTable)
      .where(eq(notificationsTable.task_id, testTask.id))
      .execute();

    expect(notifications).toHaveLength(0);
  });

  it('should not create notification when other fields change', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      title: 'Updated Title',
      priority: 'high'
    };

    await updateTask(input);

    // Check no notification was created
    const notifications = await db.select()
      .from(notificationsTable)
      .where(eq(notificationsTable.task_id, testTask.id))
      .execute();

    expect(notifications).toHaveLength(0);
  });

  it('should persist changes in database', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      title: 'Database Test Task',
      status: 'in_progress'
    };

    await updateTask(input);

    // Query database directly to verify persistence
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, testTask.id))
      .execute();

    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toEqual('Database Test Task');
    expect(tasks[0].status).toEqual('in_progress');
    expect(tasks[0].updated_at).toBeInstanceOf(Date);
  });

  it('should throw error for non-existent task', async () => {
    const input: UpdateTaskInput = {
      id: 99999,
      title: 'Non-existent Task'
    };

    await expect(updateTask(input)).rejects.toThrow(/Task with id 99999 not found/);
  });

  it('should throw error for non-existent assignee', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      assignee_id: 99999
    };

    await expect(updateTask(input)).rejects.toThrow(/User with id 99999 not found/);
  });

  it('should handle null description update', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      description: null
    };

    const result = await updateTask(input);

    expect(result.description).toBeNull();
    expect(result.title).toEqual('Original Task'); // Should remain unchanged
  });

  it('should handle partial updates correctly', async () => {
    const input: UpdateTaskInput = {
      id: testTask.id,
      priority: 'high'
    };

    const result = await updateTask(input);

    // Only priority should change
    expect(result.priority).toEqual('high');
    expect(result.title).toEqual('Original Task');
    expect(result.description).toEqual('Original description');
    expect(result.status).toEqual('todo');
    expect(result.assignee_id).toEqual(testUser.id);
  });
});