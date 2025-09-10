import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable, notificationsTable } from '../db/schema';
import { markNotificationRead } from '../handlers/mark_notification_read';
import { eq } from 'drizzle-orm';

describe('markNotificationRead', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUserId: number;
  let otherUserId: number;
  let testTaskId: number;
  let testNotificationId: number;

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
          email: 'other@example.com',
          name: 'Other User',
          role: 'user'
        }
      ])
      .returning()
      .execute();

    testUserId = users[0].id;
    otherUserId = users[1].id;

    // Create a test task
    const tasks = await db.insert(tasksTable)
      .values({
        title: 'Test Task',
        description: 'A test task',
        due_date: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
        assignee_id: testUserId,
        priority: 'medium',
        status: 'todo'
      })
      .returning()
      .execute();

    testTaskId = tasks[0].id;

    // Create a test notification (unread)
    const notifications = await db.insert(notificationsTable)
      .values({
        user_id: testUserId,
        title: 'Test Notification',
        message: 'This is a test notification',
        channels: ['in_website', 'email'],
        trigger: 'task_assigned',
        task_id: testTaskId,
        sent_at: new Date()
      })
      .returning()
      .execute();

    testNotificationId = notifications[0].id;
  });

  it('should mark notification as read', async () => {
    const result = await markNotificationRead(testNotificationId, testUserId);

    expect(result.id).toEqual(testNotificationId);
    expect(result.user_id).toEqual(testUserId);
    expect(result.title).toEqual('Test Notification');
    expect(result.message).toEqual('This is a test notification');
    expect(result.channels).toEqual(['in_website', 'email']);
    expect(result.trigger).toEqual('task_assigned');
    expect(result.task_id).toEqual(testTaskId);
    expect(result.read_at).toBeInstanceOf(Date);
    expect(result.sent_at).toBeInstanceOf(Date);
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should update read_at timestamp in database', async () => {
    const beforeTime = new Date();
    
    await markNotificationRead(testNotificationId, testUserId);

    const afterTime = new Date();

    // Verify the notification was updated in the database
    const updatedNotification = await db.select()
      .from(notificationsTable)
      .where(eq(notificationsTable.id, testNotificationId))
      .execute();

    expect(updatedNotification).toHaveLength(1);
    expect(updatedNotification[0].read_at).toBeInstanceOf(Date);
    expect(updatedNotification[0].read_at!.getTime()).toBeGreaterThanOrEqual(beforeTime.getTime());
    expect(updatedNotification[0].read_at!.getTime()).toBeLessThanOrEqual(afterTime.getTime());
  });

  it('should throw error when notification does not exist', async () => {
    const nonExistentId = 99999;

    await expect(markNotificationRead(nonExistentId, testUserId)).rejects.toThrow(/not found or access denied/i);
  });

  it('should throw error when user tries to mark another user\'s notification', async () => {
    await expect(markNotificationRead(testNotificationId, otherUserId)).rejects.toThrow(/not found or access denied/i);
  });

  it('should work with notification that has null task_id', async () => {
    // Create a notification without a task
    const notification = await db.insert(notificationsTable)
      .values({
        user_id: testUserId,
        title: 'General Notification',
        message: 'This is a general notification',
        channels: ['in_app'],
        trigger: 'escalation',
        task_id: null,
        sent_at: new Date()
      })
      .returning()
      .execute();

    const result = await markNotificationRead(notification[0].id, testUserId);

    expect(result.task_id).toBeNull();
    expect(result.read_at).toBeInstanceOf(Date);
  });

  it('should handle notification that is already read', async () => {
    // First mark it as read
    await markNotificationRead(testNotificationId, testUserId);

    // Then mark it as read again
    const result = await markNotificationRead(testNotificationId, testUserId);

    expect(result.read_at).toBeInstanceOf(Date);
    expect(result.id).toEqual(testNotificationId);
  });

  it('should preserve other notification fields when marking as read', async () => {
    const originalNotification = await db.select()
      .from(notificationsTable)
      .where(eq(notificationsTable.id, testNotificationId))
      .execute();

    const result = await markNotificationRead(testNotificationId, testUserId);

    // All original fields should be preserved
    expect(result.title).toEqual(originalNotification[0].title);
    expect(result.message).toEqual(originalNotification[0].message);
    expect(result.channels).toEqual(originalNotification[0].channels as ('in_website' | 'in_app' | 'email')[]);
    expect(result.trigger).toEqual(originalNotification[0].trigger);
    expect(result.task_id).toEqual(originalNotification[0].task_id);
    expect(result.sent_at?.getTime()).toEqual(originalNotification[0].sent_at!.getTime());
    expect(result.created_at.getTime()).toEqual(originalNotification[0].created_at.getTime());
  });
});