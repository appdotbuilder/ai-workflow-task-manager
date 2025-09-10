import { db } from '../db';
import { escalationsTable } from '../db/schema';
import { type Escalation } from '../schema';

export const getEscalations = async (): Promise<Escalation[]> => {
  try {
    // Fetch all escalations from the database
    const result = await db.select()
      .from(escalationsTable)
      .execute();

    // Return escalations (no numeric conversions needed for this table)
    return result;
  } catch (error) {
    console.error('Failed to fetch escalations:', error);
    throw error;
  }
};