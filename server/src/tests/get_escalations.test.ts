import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable, escalationsTable } from '../db/schema';
import { getEscalations } from '../handlers/get_escalations';

describe('getEscalations', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return empty array when no escalations exist', async () => {
    const result = await getEscalations();
    expect(result).toEqual([]);
  });

  it('should fetch all escalations', async () => {
    // Create prerequisite user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create prerequisite task
    const taskResult = await db.insert(tasksTable)
      .values({
        title: 'Test Task',
        description: 'A test task',
        due_date: new Date('2024-12-31'),
        assignee_id: userId,
        priority: 'high',
        status: 'escalated'
      })
      .returning()
      .execute();

    const taskId = taskResult[0].id;

    // Create test escalations
    await db.insert(escalationsTable)
      .values([
        {
          task_id: taskId,
          reason: 'Task overdue by 3 days',
          triggered_by_ai: true,
          resolved: false
        },
        {
          task_id: taskId,
          reason: 'Manual escalation by manager',
          triggered_by_ai: false,
          resolved: true,
          resolved_at: new Date()
        }
      ])
      .execute();

    const result = await getEscalations();

    // Verify we get all escalations
    expect(result).toHaveLength(2);
    
    // Verify first escalation
    const firstEscalation = result.find(e => e.triggered_by_ai === true);
    expect(firstEscalation).toBeDefined();
    expect(firstEscalation!.task_id).toEqual(taskId);
    expect(firstEscalation!.reason).toEqual('Task overdue by 3 days');
    expect(firstEscalation!.resolved).toEqual(false);
    expect(firstEscalation!.resolved_at).toBeNull();
    expect(firstEscalation!.id).toBeDefined();
    expect(firstEscalation!.created_at).toBeInstanceOf(Date);

    // Verify second escalation
    const secondEscalation = result.find(e => e.triggered_by_ai === false);
    expect(secondEscalation).toBeDefined();
    expect(secondEscalation!.task_id).toEqual(taskId);
    expect(secondEscalation!.reason).toEqual('Manual escalation by manager');
    expect(secondEscalation!.resolved).toEqual(true);
    expect(secondEscalation!.resolved_at).toBeInstanceOf(Date);
    expect(secondEscalation!.id).toBeDefined();
    expect(secondEscalation!.created_at).toBeInstanceOf(Date);
  });

  it('should return escalations with correct data types', async () => {
    // Create prerequisite user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin'
      })
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create prerequisite task
    const taskResult = await db.insert(tasksTable)
      .values({
        title: 'Critical Task',
        description: 'Critical task description',
        due_date: new Date('2024-01-15'),
        assignee_id: userId,
        priority: 'high',
        status: 'escalated'
      })
      .returning()
      .execute();

    const taskId = taskResult[0].id;

    // Create escalation
    await db.insert(escalationsTable)
      .values({
        task_id: taskId,
        reason: 'Critical priority with missed deadline',
        triggered_by_ai: true,
        resolved: false
      })
      .execute();

    const result = await getEscalations();

    expect(result).toHaveLength(1);
    const escalation = result[0];

    // Verify all field types
    expect(typeof escalation.id).toBe('number');
    expect(typeof escalation.task_id).toBe('number');
    expect(typeof escalation.reason).toBe('string');
    expect(typeof escalation.triggered_by_ai).toBe('boolean');
    expect(typeof escalation.resolved).toBe('boolean');
    expect(escalation.created_at).toBeInstanceOf(Date);
    expect(escalation.resolved_at).toBeNull(); // Should be null for unresolved escalation
  });

  it('should handle multiple escalations for different tasks', async () => {
    // Create prerequisite users
    const user1Result = await db.insert(usersTable)
      .values({
        email: 'user1@example.com',
        name: 'User One',
        role: 'user'
      })
      .returning()
      .execute();

    const user2Result = await db.insert(usersTable)
      .values({
        email: 'user2@example.com',
        name: 'User Two',
        role: 'user'
      })
      .returning()
      .execute();

    // Create multiple tasks
    const task1Result = await db.insert(tasksTable)
      .values({
        title: 'Task One',
        description: 'First task',
        due_date: new Date('2024-01-01'),
        assignee_id: user1Result[0].id,
        priority: 'medium',
        status: 'escalated'
      })
      .returning()
      .execute();

    const task2Result = await db.insert(tasksTable)
      .values({
        title: 'Task Two',
        description: 'Second task',
        due_date: new Date('2024-02-01'),
        assignee_id: user2Result[0].id,
        priority: 'low',
        status: 'escalated'
      })
      .returning()
      .execute();

    // Create escalations for different tasks
    await db.insert(escalationsTable)
      .values([
        {
          task_id: task1Result[0].id,
          reason: 'First task escalation',
          triggered_by_ai: false,
          resolved: true,
          resolved_at: new Date('2024-01-05')
        },
        {
          task_id: task2Result[0].id,
          reason: 'Second task escalation',
          triggered_by_ai: true,
          resolved: false
        }
      ])
      .execute();

    const result = await getEscalations();

    expect(result).toHaveLength(2);
    
    // Verify we have escalations for both tasks
    const taskIds = result.map(e => e.task_id).sort();
    expect(taskIds).toEqual([task1Result[0].id, task2Result[0].id].sort());

    // Verify escalation details
    const resolvedEscalation = result.find(e => e.resolved === true);
    const unresolvedEscalation = result.find(e => e.resolved === false);

    expect(resolvedEscalation).toBeDefined();
    expect(resolvedEscalation!.reason).toEqual('First task escalation');
    expect(resolvedEscalation!.resolved_at).toBeInstanceOf(Date);

    expect(unresolvedEscalation).toBeDefined();
    expect(unresolvedEscalation!.reason).toEqual('Second task escalation');
    expect(unresolvedEscalation!.resolved_at).toBeNull();
  });
});