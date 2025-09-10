import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable, escalationsTable } from '../db/schema';
import { resolveEscalation } from '../handlers/resolve_escalation';
import { eq } from 'drizzle-orm';

describe('resolveEscalation', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should resolve an escalation', async () => {
    // Create test user
    const user = await db.insert(usersTable)
      .values({
        email: 'user@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    // Create test task
    const task = await db.insert(tasksTable)
      .values({
        title: 'Test Task',
        description: 'A task for testing',
        due_date: new Date('2024-12-31'),
        assignee_id: user[0].id,
        priority: 'high',
        status: 'todo'
      })
      .returning()
      .execute();

    // Create test escalation
    const escalation = await db.insert(escalationsTable)
      .values({
        task_id: task[0].id,
        reason: 'Task overdue',
        triggered_by_ai: false
      })
      .returning()
      .execute();

    const escalationId = escalation[0].id;

    // Resolve the escalation
    const result = await resolveEscalation(escalationId);

    // Verify the result
    expect(result.id).toBe(escalationId);
    expect(result.resolved).toBe(true);
    expect(result.resolved_at).toBeInstanceOf(Date);
    expect(result.task_id).toBe(task[0].id);
    expect(result.reason).toBe('Task overdue');
    expect(result.triggered_by_ai).toBe(false);
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should save resolved escalation to database', async () => {
    // Create test user
    const user = await db.insert(usersTable)
      .values({
        email: 'user@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    // Create test task
    const task = await db.insert(tasksTable)
      .values({
        title: 'Test Task',
        description: 'A task for testing',
        due_date: new Date('2024-12-31'),
        assignee_id: user[0].id,
        priority: 'medium',
        status: 'in_progress'
      })
      .returning()
      .execute();

    // Create test escalation
    const escalation = await db.insert(escalationsTable)
      .values({
        task_id: task[0].id,
        reason: 'AI detected anomaly',
        triggered_by_ai: true
      })
      .returning()
      .execute();

    const escalationId = escalation[0].id;

    // Resolve the escalation
    await resolveEscalation(escalationId);

    // Query the database to verify the escalation was updated
    const updatedEscalations = await db.select()
      .from(escalationsTable)
      .where(eq(escalationsTable.id, escalationId))
      .execute();

    expect(updatedEscalations).toHaveLength(1);
    const updatedEscalation = updatedEscalations[0];
    expect(updatedEscalation.resolved).toBe(true);
    expect(updatedEscalation.resolved_at).toBeInstanceOf(Date);
    expect(updatedEscalation.task_id).toBe(task[0].id);
    expect(updatedEscalation.reason).toBe('AI detected anomaly');
    expect(updatedEscalation.triggered_by_ai).toBe(true);
  });

  it('should throw error when escalation does not exist', async () => {
    const nonExistentId = 99999;

    await expect(resolveEscalation(nonExistentId))
      .rejects
      .toThrow(/Escalation with id 99999 not found/i);
  });

  it('should handle multiple escalations correctly', async () => {
    // Create test user
    const user = await db.insert(usersTable)
      .values({
        email: 'user@example.com',
        name: 'Test User',
        role: 'admin'
      })
      .returning()
      .execute();

    // Create test tasks
    const task1 = await db.insert(tasksTable)
      .values({
        title: 'Task 1',
        description: 'First task',
        due_date: new Date('2024-12-31'),
        assignee_id: user[0].id,
        priority: 'high',
        status: 'escalated'
      })
      .returning()
      .execute();

    const task2 = await db.insert(tasksTable)
      .values({
        title: 'Task 2',
        description: 'Second task',
        due_date: new Date('2024-11-30'),
        assignee_id: user[0].id,
        priority: 'low',
        status: 'todo'
      })
      .returning()
      .execute();

    // Create test escalations
    const escalation1 = await db.insert(escalationsTable)
      .values({
        task_id: task1[0].id,
        reason: 'Priority escalation',
        triggered_by_ai: false
      })
      .returning()
      .execute();

    const escalation2 = await db.insert(escalationsTable)
      .values({
        task_id: task2[0].id,
        reason: 'Deadline approaching',
        triggered_by_ai: true
      })
      .returning()
      .execute();

    // Resolve only the first escalation
    await resolveEscalation(escalation1[0].id);

    // Verify first escalation is resolved
    const resolvedEscalations = await db.select()
      .from(escalationsTable)
      .where(eq(escalationsTable.id, escalation1[0].id))
      .execute();

    expect(resolvedEscalations[0].resolved).toBe(true);
    expect(resolvedEscalations[0].resolved_at).toBeInstanceOf(Date);

    // Verify second escalation is still unresolved
    const unresolvedEscalations = await db.select()
      .from(escalationsTable)
      .where(eq(escalationsTable.id, escalation2[0].id))
      .execute();

    expect(unresolvedEscalations[0].resolved).toBe(false);
    expect(unresolvedEscalations[0].resolved_at).toBeNull();
  });

  it('should preserve original escalation data when resolving', async () => {
    // Create test user
    const user = await db.insert(usersTable)
      .values({
        email: 'preserve@example.com',
        name: 'Preserve User',
        role: 'user'
      })
      .returning()
      .execute();

    // Create test task
    const task = await db.insert(tasksTable)
      .values({
        title: 'Preserve Task',
        description: 'Task to test data preservation',
        due_date: new Date('2024-10-15'),
        assignee_id: user[0].id,
        priority: 'medium',
        status: 'under_review'
      })
      .returning()
      .execute();

    const originalReason = 'Complex issue requiring attention';
    const originalTriggeredByAi = true;

    // Create test escalation with specific data
    const escalation = await db.insert(escalationsTable)
      .values({
        task_id: task[0].id,
        reason: originalReason,
        triggered_by_ai: originalTriggeredByAi
      })
      .returning()
      .execute();

    const originalCreatedAt = escalation[0].created_at;

    // Resolve the escalation
    const result = await resolveEscalation(escalation[0].id);

    // Verify all original data is preserved
    expect(result.task_id).toBe(task[0].id);
    expect(result.reason).toBe(originalReason);
    expect(result.triggered_by_ai).toBe(originalTriggeredByAi);
    expect(result.created_at).toEqual(originalCreatedAt);
    
    // Verify resolution fields are set
    expect(result.resolved).toBe(true);
    expect(result.resolved_at).toBeInstanceOf(Date);
    expect(result.resolved_at!.getTime()).toBeGreaterThan(originalCreatedAt.getTime());
  });
});