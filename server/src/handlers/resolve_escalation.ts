import { db } from '../db';
import { escalationsTable } from '../db/schema';
import { type Escalation } from '../schema';
import { eq } from 'drizzle-orm';

export const resolveEscalation = async (escalationId: number): Promise<Escalation> => {
  try {
    // Update escalation to mark as resolved
    const result = await db.update(escalationsTable)
      .set({
        resolved: true,
        resolved_at: new Date()
      })
      .where(eq(escalationsTable.id, escalationId))
      .returning()
      .execute();

    if (result.length === 0) {
      throw new Error(`Escalation with id ${escalationId} not found`);
    }

    return result[0];
  } catch (error) {
    console.error('Escalation resolution failed:', error);
    throw error;
  }
};