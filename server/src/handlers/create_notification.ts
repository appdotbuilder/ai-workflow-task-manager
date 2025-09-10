import { db } from '../db';
import { notificationsTable } from '../db/schema';
import { type CreateNotificationInput, type Notification } from '../schema';

export const createNotification = async (input: CreateNotificationInput): Promise<Notification> => {
  try {
    // Insert notification record
    const result = await db.insert(notificationsTable)
      .values({
        user_id: input.user_id,
        title: input.title,
        message: input.message,
        channels: input.channels,
        trigger: input.trigger,
        task_id: input.task_id
      })
      .returning()
      .execute();

    const notification = result[0];
    return {
      ...notification,
      channels: notification.channels as ('in_website' | 'in_app' | 'email')[]
    };
  } catch (error) {
    console.error('Notification creation failed:', error);
    throw error;
  }
};