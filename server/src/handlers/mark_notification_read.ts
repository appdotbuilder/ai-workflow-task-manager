import { db } from '../db';
import { notificationsTable } from '../db/schema';
import { type Notification } from '../schema';
import { eq, and } from 'drizzle-orm';

export async function markNotificationRead(notificationId: number, userId: number): Promise<Notification> {
  try {
    // First, verify the notification exists and belongs to the user
    const existingNotification = await db.select()
      .from(notificationsTable)
      .where(
        and(
          eq(notificationsTable.id, notificationId),
          eq(notificationsTable.user_id, userId)
        )
      )
      .execute();

    if (existingNotification.length === 0) {
      throw new Error('Notification not found or access denied');
    }

    // Update the notification to mark it as read
    const result = await db.update(notificationsTable)
      .set({ 
        read_at: new Date()
      })
      .where(
        and(
          eq(notificationsTable.id, notificationId),
          eq(notificationsTable.user_id, userId)
        )
      )
      .returning()
      .execute();

    if (result.length === 0) {
      throw new Error('Failed to mark notification as read');
    }

    const notification = result[0];
    
    return {
      ...notification,
      channels: notification.channels as ('in_website' | 'in_app' | 'email')[]
    };
  } catch (error) {
    console.error('Failed to mark notification as read:', error);
    throw error;
  }
}