import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, notificationsTable, tasksTable } from '../db/schema';
import { type CreateNotificationInput, type NotificationChannel, type NotificationTrigger } from '../schema';
import { getUserNotifications } from '../handlers/get_user_notifications';

// Test data
const testUser1 = {
  email: 'user1@example.com',
  name: 'Test User 1',
  role: 'user' as const
};

const testUser2 = {
  email: 'user2@example.com', 
  name: 'Test User 2',
  role: 'admin' as const
};

const testTask = {
  title: 'Test Task',
  description: 'A task for testing',
  due_date: new Date(),
  assignee_id: 1, // Will be set after user creation
  priority: 'medium' as const,
  status: 'todo' as const
};

describe('getUserNotifications', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return notifications for a specific user', async () => {
    // Create users
    const [user1, user2] = await db.insert(usersTable)
      .values([testUser1, testUser2])
      .returning()
      .execute();

    // Create task
    const [task] = await db.insert(tasksTable)
      .values({
        ...testTask,
        assignee_id: user1.id
      })
      .returning()
      .execute();

    // Create notifications for user1
    await db.insert(notificationsTable)
      .values([
        {
          user_id: user1.id,
          title: 'Task Assigned',
          message: 'You have been assigned a new task',
          channels: ['in_app', 'email'],
          trigger: 'task_assigned',
          task_id: task.id
        },
        {
          user_id: user1.id,
          title: 'Due Date Approaching',
          message: 'Task deadline is approaching',
          channels: ['in_website'],
          trigger: 'due_date_approaching',
          task_id: task.id
        }
      ])
      .execute();

    // Create notification for user2 (should not be returned)
    await db.insert(notificationsTable)
      .values({
        user_id: user2.id,
        title: 'Admin Notification',
        message: 'Admin only notification',
        channels: ['email'],
        trigger: 'escalation',
        task_id: null
      })
      .execute();

    // Get notifications for user1
    const notifications = await getUserNotifications(user1.id);

    // Should return only user1's notifications
    expect(notifications).toHaveLength(2);
    
    // Verify notifications belong to user1
    notifications.forEach(notification => {
      expect(notification.user_id).toEqual(user1.id);
    });

    // Verify notification details
    const taskAssignedNotification = notifications.find(n => n.trigger === 'task_assigned');
    expect(taskAssignedNotification).toBeDefined();
    expect(taskAssignedNotification!.title).toEqual('Task Assigned');
    expect(taskAssignedNotification!.message).toEqual('You have been assigned a new task');
    expect(taskAssignedNotification!.channels).toEqual(['in_app', 'email']);
    expect(taskAssignedNotification!.task_id).toEqual(task.id);

    const dueDateNotification = notifications.find(n => n.trigger === 'due_date_approaching');
    expect(dueDateNotification).toBeDefined();
    expect(dueDateNotification!.title).toEqual('Due Date Approaching');
    expect(dueDateNotification!.channels).toEqual(['in_website']);
  });

  it('should return notifications ordered by creation date (newest first)', async () => {
    // Create user
    const [user] = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    // Create notifications with different timestamps
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);

    await db.insert(notificationsTable)
      .values([
        {
          user_id: user.id,
          title: 'Oldest Notification',
          message: 'This was created first',
          channels: ['email'],
          trigger: 'task_assigned',
          task_id: null,
          created_at: twoHoursAgo
        },
        {
          user_id: user.id,
          title: 'Middle Notification',
          message: 'This was created second',
          channels: ['in_app'],
          trigger: 'due_date_approaching',
          task_id: null,
          created_at: oneHourAgo
        },
        {
          user_id: user.id,
          title: 'Newest Notification',
          message: 'This was created last',
          channels: ['in_website'],
          trigger: 'escalation',
          task_id: null,
          created_at: now
        }
      ])
      .execute();

    const notifications = await getUserNotifications(user.id);

    // Should be ordered by creation date (newest first)
    expect(notifications).toHaveLength(3);
    expect(notifications[0].title).toEqual('Newest Notification');
    expect(notifications[1].title).toEqual('Middle Notification');
    expect(notifications[2].title).toEqual('Oldest Notification');

    // Verify dates are in descending order
    expect(notifications[0].created_at >= notifications[1].created_at).toBe(true);
    expect(notifications[1].created_at >= notifications[2].created_at).toBe(true);
  });

  it('should return empty array for user with no notifications', async () => {
    // Create user
    const [user] = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    const notifications = await getUserNotifications(user.id);

    expect(notifications).toHaveLength(0);
    expect(notifications).toEqual([]);
  });

  it('should handle notifications with read and sent timestamps', async () => {
    // Create user
    const [user] = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    const now = new Date();
    const readTime = new Date(now.getTime() + 30 * 60 * 1000); // 30 minutes later
    const sentTime = new Date(now.getTime() - 10 * 60 * 1000); // 10 minutes earlier

    // Create notification with read and sent timestamps
    await db.insert(notificationsTable)
      .values({
        user_id: user.id,
        title: 'Read Notification',
        message: 'This notification has been read and sent',
        channels: ['email', 'in_app'],
        trigger: 'task_submitted',
        task_id: null,
        read_at: readTime,
        sent_at: sentTime
      })
      .execute();

    const notifications = await getUserNotifications(user.id);

    expect(notifications).toHaveLength(1);
    expect(notifications[0].read_at).toBeInstanceOf(Date);
    expect(notifications[0].sent_at).toBeInstanceOf(Date);
    expect(notifications[0].read_at).toEqual(readTime);
    expect(notifications[0].sent_at).toEqual(sentTime);
  });

  it('should handle notifications with null read and sent timestamps', async () => {
    // Create user
    const [user] = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    // Create notification without read and sent timestamps
    await db.insert(notificationsTable)
      .values({
        user_id: user.id,
        title: 'Unread Notification',
        message: 'This notification has not been read or sent',
        channels: ['in_website'],
        trigger: 'escalation',
        task_id: null,
        read_at: null,
        sent_at: null
      })
      .execute();

    const notifications = await getUserNotifications(user.id);

    expect(notifications).toHaveLength(1);
    expect(notifications[0].read_at).toBeNull();
    expect(notifications[0].sent_at).toBeNull();
  });

  it('should handle all notification channels and triggers', async () => {
    // Create user
    const [user] = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    // Create task for task-related notifications
    const [task] = await db.insert(tasksTable)
      .values({
        ...testTask,
        assignee_id: user.id
      })
      .returning()
      .execute();

    // Create notifications with all possible channels and triggers
    await db.insert(notificationsTable)
      .values([
        {
          user_id: user.id,
          title: 'All Channels',
          message: 'Notification with all channels',
          channels: ['in_website', 'in_app', 'email'],
          trigger: 'task_assigned',
          task_id: task.id
        },
        {
          user_id: user.id,
          title: 'Due Date Alert',
          message: 'Due date approaching notification',
          channels: ['email'],
          trigger: 'due_date_approaching',
          task_id: task.id
        },
        {
          user_id: user.id,
          title: 'Task Submitted',
          message: 'Task has been submitted',
          channels: ['in_app'],
          trigger: 'task_submitted',
          task_id: task.id
        },
        {
          user_id: user.id,
          title: 'Escalation Notice',
          message: 'Task has been escalated',
          channels: ['in_website', 'email'],
          trigger: 'escalation',
          task_id: task.id
        }
      ])
      .execute();

    const notifications = await getUserNotifications(user.id);

    expect(notifications).toHaveLength(4);

    // Verify all notification types are present
    const triggers = notifications.map(n => n.trigger);
    expect(triggers).toContain('task_assigned');
    expect(triggers).toContain('due_date_approaching');
    expect(triggers).toContain('task_submitted');
    expect(triggers).toContain('escalation');

    // Verify channels are properly parsed
    const allChannelsNotification = notifications.find(n => n.title === 'All Channels');
    expect(allChannelsNotification!.channels).toEqual(['in_website', 'in_app', 'email']);
  });

  it('should return empty array for non-existent user', async () => {
    const notifications = await getUserNotifications(999); // Non-existent user ID

    expect(notifications).toHaveLength(0);
    expect(notifications).toEqual([]);
  });
});