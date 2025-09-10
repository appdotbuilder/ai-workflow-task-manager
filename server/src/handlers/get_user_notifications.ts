import { db } from '../db';
import { notificationsTable } from '../db/schema';
import { type Notification } from '../schema';
import { eq, desc } from 'drizzle-orm';

export const getUserNotifications = async (userId: number): Promise<Notification[]> => {
  try {
    // Fetch notifications for the specific user, ordered by creation date (newest first)
    const results = await db.select()
      .from(notificationsTable)
      .where(eq(notificationsTable.user_id, userId))
      .orderBy(desc(notificationsTable.created_at))
      .execute();

    // Return notifications with proper date coercion
    return results.map(notification => ({
      ...notification,
      channels: notification.channels as Array<'in_website' | 'in_app' | 'email'>,
      created_at: new Date(notification.created_at),
      read_at: notification.read_at ? new Date(notification.read_at) : null,
      sent_at: notification.sent_at ? new Date(notification.sent_at) : null
    }));
  } catch (error) {
    console.error('Get user notifications failed:', error);
    throw error;
  }
};