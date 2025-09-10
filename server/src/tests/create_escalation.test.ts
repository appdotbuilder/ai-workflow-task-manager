import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { escalationsTable, tasksTable, usersTable } from '../db/schema';
import { type CreateEscalationInput } from '../schema';
import { createEscalation } from '../handlers/create_escalation';
import { eq } from 'drizzle-orm';

describe('createEscalation', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUser: any;
  let testTask: any;

  beforeEach(async () => {
    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'user'
      })
      .returning()
      .execute();
    testUser = userResult[0];

    // Create test task
    const taskResult = await db.insert(tasksTable)
      .values({
        title: 'Test Task',
        description: 'A task for testing',
        due_date: new Date('2024-12-31'),
        assignee_id: testUser.id,
        priority: 'high',
        status: 'todo'
      })
      .returning()
      .execute();
    testTask = taskResult[0];
  });

  const testInput: CreateEscalationInput = {
    task_id: 1, // Will be overridden with actual task ID
    reason: 'Task is overdue and critical',
    triggered_by_ai: true
  };

  it('should create an escalation', async () => {
    const input = { ...testInput, task_id: testTask.id };
    const result = await createEscalation(input);

    // Basic field validation
    expect(result.task_id).toEqual(testTask.id);
    expect(result.reason).toEqual('Task is overdue and critical');
    expect(result.triggered_by_ai).toEqual(true);
    expect(result.resolved).toEqual(false);
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.resolved_at).toBeNull();
  });

  it('should save escalation to database', async () => {
    const input = { ...testInput, task_id: testTask.id };
    const result = await createEscalation(input);

    // Query escalation from database
    const escalations = await db.select()
      .from(escalationsTable)
      .where(eq(escalationsTable.id, result.id))
      .execute();

    expect(escalations).toHaveLength(1);
    expect(escalations[0].task_id).toEqual(testTask.id);
    expect(escalations[0].reason).toEqual('Task is overdue and critical');
    expect(escalations[0].triggered_by_ai).toEqual(true);
    expect(escalations[0].resolved).toEqual(false);
    expect(escalations[0].created_at).toBeInstanceOf(Date);
    expect(escalations[0].resolved_at).toBeNull();
  });

  it('should update task status to escalated', async () => {
    const input = { ...testInput, task_id: testTask.id };
    await createEscalation(input);

    // Query updated task from database
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, testTask.id))
      .execute();

    expect(tasks).toHaveLength(1);
    expect(tasks[0].status).toEqual('escalated');
    expect(tasks[0].updated_at).toBeInstanceOf(Date);
    expect(tasks[0].updated_at > testTask.updated_at).toBe(true);
  });

  it('should create escalation triggered manually by user', async () => {
    const input: CreateEscalationInput = {
      task_id: testTask.id,
      reason: 'Task requires immediate attention',
      triggered_by_ai: false
    };

    const result = await createEscalation(input);

    expect(result.triggered_by_ai).toEqual(false);
    expect(result.reason).toEqual('Task requires immediate attention');
  });

  it('should throw error for non-existent task', async () => {
    const input: CreateEscalationInput = {
      task_id: 99999, // Non-existent task ID
      reason: 'Test reason',
      triggered_by_ai: true
    };

    await expect(createEscalation(input)).rejects.toThrow(/Task with id 99999 not found/);
  });

  it('should handle task already in escalated status', async () => {
    // First escalation
    const firstInput = { ...testInput, task_id: testTask.id };
    await createEscalation(firstInput);

    // Second escalation on same task
    const secondInput: CreateEscalationInput = {
      task_id: testTask.id,
      reason: 'Additional escalation needed',
      triggered_by_ai: false
    };

    const result = await createEscalation(secondInput);

    expect(result.task_id).toEqual(testTask.id);
    expect(result.reason).toEqual('Additional escalation needed');
    expect(result.triggered_by_ai).toEqual(false);

    // Verify task status is still escalated
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, testTask.id))
      .execute();

    expect(tasks[0].status).toEqual('escalated');
  });

  it('should create multiple escalations for different tasks', async () => {
    // Create second task
    const secondTaskResult = await db.insert(tasksTable)
      .values({
        title: 'Second Test Task',
        description: 'Another task for testing',
        due_date: new Date('2024-11-30'),
        assignee_id: testUser.id,
        priority: 'medium',
        status: 'in_progress'
      })
      .returning()
      .execute();
    const secondTask = secondTaskResult[0];

    // Create escalations for both tasks
    const firstEscalation = await createEscalation({
      task_id: testTask.id,
      reason: 'First task escalation',
      triggered_by_ai: true
    });

    const secondEscalation = await createEscalation({
      task_id: secondTask.id,
      reason: 'Second task escalation',
      triggered_by_ai: false
    });

    expect(firstEscalation.task_id).toEqual(testTask.id);
    expect(secondEscalation.task_id).toEqual(secondTask.id);
    expect(firstEscalation.id).not.toEqual(secondEscalation.id);

    // Verify both tasks are escalated
    const allTasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.assignee_id, testUser.id))
      .execute();

    const escalatedTasks = allTasks.filter(task => task.status === 'escalated');
    expect(escalatedTasks).toHaveLength(2);
  });
});