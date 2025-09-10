import { db } from '../db';
import { escalationsTable, tasksTable, usersTable } from '../db/schema';
import { type CreateEscalationInput, type Escalation } from '../schema';
import { eq } from 'drizzle-orm';

export const createEscalation = async (input: CreateEscalationInput): Promise<Escalation> => {
  try {
    // Verify the task exists before creating escalation
    const task = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, input.task_id))
      .execute();

    if (task.length === 0) {
      throw new Error(`Task with id ${input.task_id} not found`);
    }

    // Insert escalation record
    const result = await db.insert(escalationsTable)
      .values({
        task_id: input.task_id,
        reason: input.reason,
        triggered_by_ai: input.triggered_by_ai
      })
      .returning()
      .execute();

    // Update task status to escalated if not already
    await db.update(tasksTable)
      .set({ 
        status: 'escalated',
        updated_at: new Date()
      })
      .where(eq(tasksTable.id, input.task_id))
      .execute();

    return result[0];
  } catch (error) {
    console.error('Escalation creation failed:', error);
    throw error;
  }
};