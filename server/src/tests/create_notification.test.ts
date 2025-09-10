import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { notificationsTable, usersTable, tasksTable } from '../db/schema';
import { type CreateNotificationInput } from '../schema';
import { createNotification } from '../handlers/create_notification';
import { eq } from 'drizzle-orm';

describe('createNotification', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Test data
  let testUserId: number;
  let testTaskId: number;

  const setupTestData = async () => {
    // Create test user first
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    
    testUserId = userResult[0].id;

    // Create test task
    const taskResult = await db.insert(tasksTable)
      .values({
        title: 'Test Task',
        description: 'Test task description',
        due_date: new Date(),
        assignee_id: testUserId,
        priority: 'medium',
        status: 'todo'
      })
      .returning()
      .execute();
    
    testTaskId = taskResult[0].id;
  };

  it('should create a notification with task reference', async () => {
    await setupTestData();

    const testInput: CreateNotificationInput = {
      user_id: testUserId,
      title: 'Task Assigned',
      message: 'You have been assigned a new task',
      channels: ['in_app', 'email'],
      trigger: 'task_assigned',
      task_id: testTaskId
    };

    const result = await createNotification(testInput);

    // Basic field validation
    expect(result.id).toBeDefined();
    expect(result.user_id).toEqual(testUserId);
    expect(result.title).toEqual('Task Assigned');
    expect(result.message).toEqual('You have been assigned a new task');
    expect(result.channels).toEqual(['in_app', 'email']);
    expect(result.trigger).toEqual('task_assigned');
    expect(result.task_id).toEqual(testTaskId);
    expect(result.read_at).toBeNull();
    expect(result.sent_at).toBeNull();
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should create a notification without task reference', async () => {
    await setupTestData();

    const testInput: CreateNotificationInput = {
      user_id: testUserId,
      title: 'General Notification',
      message: 'This is a general notification',
      channels: ['in_website'],
      trigger: 'escalation',
      task_id: null
    };

    const result = await createNotification(testInput);

    expect(result.id).toBeDefined();
    expect(result.user_id).toEqual(testUserId);
    expect(result.title).toEqual('General Notification');
    expect(result.message).toEqual('This is a general notification');
    expect(result.channels).toEqual(['in_website']);
    expect(result.trigger).toEqual('escalation');
    expect(result.task_id).toBeNull();
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should save notification to database', async () => {
    await setupTestData();

    const testInput: CreateNotificationInput = {
      user_id: testUserId,
      title: 'Due Date Approaching',
      message: 'Your task is due soon',
      channels: ['in_app', 'in_website', 'email'],
      trigger: 'due_date_approaching',
      task_id: testTaskId
    };

    const result = await createNotification(testInput);

    // Verify in database
    const notifications = await db.select()
      .from(notificationsTable)
      .where(eq(notificationsTable.id, result.id))
      .execute();

    expect(notifications).toHaveLength(1);
    const savedNotification = notifications[0];
    
    expect(savedNotification.user_id).toEqual(testUserId);
    expect(savedNotification.title).toEqual('Due Date Approaching');
    expect(savedNotification.message).toEqual('Your task is due soon');
    expect(savedNotification.channels).toEqual(['in_app', 'in_website', 'email']);
    expect(savedNotification.trigger).toEqual('due_date_approaching');
    expect(savedNotification.task_id).toEqual(testTaskId);
    expect(savedNotification.read_at).toBeNull();
    expect(savedNotification.sent_at).toBeNull();
    expect(savedNotification.created_at).toBeInstanceOf(Date);
  });

  it('should handle different notification triggers and channels', async () => {
    await setupTestData();

    const testCases = [
      {
        trigger: 'task_assigned' as const,
        channels: ['in_app'] as ('in_website' | 'in_app' | 'email')[],
        title: 'Task Assignment'
      },
      {
        trigger: 'task_submitted' as const,
        channels: ['email', 'in_website'] as ('in_website' | 'in_app' | 'email')[],
        title: 'Task Submission'
      },
      {
        trigger: 'escalation' as const,
        channels: ['in_app', 'email', 'in_website'] as ('in_website' | 'in_app' | 'email')[],
        title: 'Escalation Alert'
      }
    ];

    for (const testCase of testCases) {
      const testInput: CreateNotificationInput = {
        user_id: testUserId,
        title: testCase.title,
        message: `Test message for ${testCase.trigger}`,
        channels: testCase.channels,
        trigger: testCase.trigger,
        task_id: testTaskId
      };

      const result = await createNotification(testInput);

      expect(result.trigger).toEqual(testCase.trigger);
      expect(result.channels).toEqual(testCase.channels);
      expect(result.title).toEqual(testCase.title);
    }
  });

  it('should validate foreign key constraints', async () => {
    // Test with non-existent user_id should fail
    const invalidUserInput: CreateNotificationInput = {
      user_id: 99999, // Non-existent user
      title: 'Test Notification',
      message: 'Test message',
      channels: ['in_app'],
      trigger: 'task_assigned',
      task_id: null
    };

    await expect(createNotification(invalidUserInput)).rejects.toThrow(/violates foreign key constraint/i);
  });
});