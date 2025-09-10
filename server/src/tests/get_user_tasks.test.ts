import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable } from '../db/schema';
import { type TaskFilter, type CreateUserInput, type CreateTaskInput } from '../schema';
import { getUserTasks } from '../handlers/get_user_tasks';

describe('getUserTasks', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Test data
  let testUserId1: number;
  let testUserId2: number;

  const createTestUser = async (userData: CreateUserInput): Promise<number> => {
    const result = await db.insert(usersTable)
      .values({
        email: userData.email,
        name: userData.name,
        role: userData.role
      })
      .returning()
      .execute();
    
    return result[0].id;
  };

  const createTestTask = async (taskData: CreateTaskInput): Promise<number> => {
    const result = await db.insert(tasksTable)
      .values({
        title: taskData.title,
        description: taskData.description,
        due_date: taskData.due_date,
        assignee_id: taskData.assignee_id,
        priority: taskData.priority,
        status: taskData.status
      })
      .returning()
      .execute();
    
    return result[0].id;
  };

  it('should fetch all tasks for a user', async () => {
    // Create test users
    testUserId1 = await createTestUser({
      email: 'user1@example.com',
      name: 'Test User 1',
      role: 'user'
    });

    testUserId2 = await createTestUser({
      email: 'user2@example.com', 
      name: 'Test User 2',
      role: 'user'
    });

    // Create tasks for different users
    await createTestTask({
      title: 'Task 1 for User 1',
      description: 'First task',
      due_date: new Date('2024-12-31'),
      assignee_id: testUserId1,
      priority: 'high',
      status: 'todo'
    });

    await createTestTask({
      title: 'Task 2 for User 1',
      description: 'Second task',
      due_date: new Date('2024-11-15'),
      assignee_id: testUserId1,
      priority: 'medium',
      status: 'in_progress'
    });

    await createTestTask({
      title: 'Task for User 2',
      description: 'Other user task',
      due_date: new Date('2024-12-01'),
      assignee_id: testUserId2,
      priority: 'low',
      status: 'done'
    });

    const results = await getUserTasks(testUserId1);

    expect(results).toHaveLength(2);
    expect(results[0].assignee_id).toBe(testUserId1);
    expect(results[1].assignee_id).toBe(testUserId1);
    expect(results.find(task => task.title === 'Task 1 for User 1')).toBeDefined();
    expect(results.find(task => task.title === 'Task 2 for User 1')).toBeDefined();
    expect(results.find(task => task.title === 'Task for User 2')).toBeUndefined();
  });

  it('should filter tasks by status', async () => {
    testUserId1 = await createTestUser({
      email: 'user1@example.com',
      name: 'Test User 1',
      role: 'user'
    });

    // Create tasks with different statuses
    await createTestTask({
      title: 'Todo Task',
      description: 'Task in todo',
      due_date: new Date('2024-12-31'),
      assignee_id: testUserId1,
      priority: 'medium',
      status: 'todo'
    });

    await createTestTask({
      title: 'In Progress Task',
      description: 'Task in progress',
      due_date: new Date('2024-11-15'),
      assignee_id: testUserId1,
      priority: 'high',
      status: 'in_progress'
    });

    await createTestTask({
      title: 'Done Task',
      description: 'Completed task',
      due_date: new Date('2024-10-01'),
      assignee_id: testUserId1,
      priority: 'low',
      status: 'done'
    });

    const filter: TaskFilter = { status: 'in_progress' };
    const results = await getUserTasks(testUserId1, filter);

    expect(results).toHaveLength(1);
    expect(results[0].status).toBe('in_progress');
    expect(results[0].title).toBe('In Progress Task');
  });

  it('should filter tasks by priority', async () => {
    testUserId1 = await createTestUser({
      email: 'user1@example.com',
      name: 'Test User 1',
      role: 'user'
    });

    // Create tasks with different priorities
    await createTestTask({
      title: 'High Priority Task',
      description: 'Urgent task',
      due_date: new Date('2024-12-31'),
      assignee_id: testUserId1,
      priority: 'high',
      status: 'todo'
    });

    await createTestTask({
      title: 'Medium Priority Task',
      description: 'Normal task',
      due_date: new Date('2024-11-15'),
      assignee_id: testUserId1,
      priority: 'medium',
      status: 'in_progress'
    });

    await createTestTask({
      title: 'Low Priority Task',
      description: 'Less important task',
      due_date: new Date('2024-10-01'),
      assignee_id: testUserId1,
      priority: 'low',
      status: 'done'
    });

    const filter: TaskFilter = { priority: 'high' };
    const results = await getUserTasks(testUserId1, filter);

    expect(results).toHaveLength(1);
    expect(results[0].priority).toBe('high');
    expect(results[0].title).toBe('High Priority Task');
  });

  it('should filter overdue tasks', async () => {
    testUserId1 = await createTestUser({
      email: 'user1@example.com',
      name: 'Test User 1',
      role: 'user'
    });

    const pastDate = new Date('2020-01-01'); // Definitely overdue
    const futureDate = new Date('2030-12-31'); // Definitely not overdue

    // Create overdue task
    await createTestTask({
      title: 'Overdue Task',
      description: 'This task is overdue',
      due_date: pastDate,
      assignee_id: testUserId1,
      priority: 'high',
      status: 'todo'
    });

    // Create future task
    await createTestTask({
      title: 'Future Task',
      description: 'This task is not due yet',
      due_date: futureDate,
      assignee_id: testUserId1,
      priority: 'medium',
      status: 'todo'
    });

    const filter: TaskFilter = { overdue: true };
    const results = await getUserTasks(testUserId1, filter);

    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('Overdue Task');
    expect(results[0].due_date).toEqual(pastDate);
  });

  it('should apply multiple filters simultaneously', async () => {
    testUserId1 = await createTestUser({
      email: 'user1@example.com',
      name: 'Test User 1',
      role: 'user'
    });

    const pastDate = new Date('2020-01-01');
    const futureDate = new Date('2030-12-31');

    // Create tasks with various combinations
    await createTestTask({
      title: 'Overdue High Priority Todo',
      description: 'Matches all filters',
      due_date: pastDate,
      assignee_id: testUserId1,
      priority: 'high',
      status: 'todo'
    });

    await createTestTask({
      title: 'Overdue Medium Priority Todo',
      description: 'Overdue but wrong priority',
      due_date: pastDate,
      assignee_id: testUserId1,
      priority: 'medium',
      status: 'todo'
    });

    await createTestTask({
      title: 'Future High Priority Todo',
      description: 'Right priority and status but not overdue',
      due_date: futureDate,
      assignee_id: testUserId1,
      priority: 'high',
      status: 'todo'
    });

    await createTestTask({
      title: 'Overdue High Priority Done',
      description: 'Overdue and high priority but wrong status',
      due_date: pastDate,
      assignee_id: testUserId1,
      priority: 'high',
      status: 'done'
    });

    const filter: TaskFilter = {
      status: 'todo',
      priority: 'high',
      overdue: true
    };

    const results = await getUserTasks(testUserId1, filter);

    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('Overdue High Priority Todo');
    expect(results[0].status).toBe('todo');
    expect(results[0].priority).toBe('high');
    expect(results[0].due_date).toEqual(pastDate);
  });

  it('should return empty array when no tasks match filters', async () => {
    testUserId1 = await createTestUser({
      email: 'user1@example.com',
      name: 'Test User 1',
      role: 'user'
    });

    await createTestTask({
      title: 'Test Task',
      description: 'A task that exists',
      due_date: new Date('2024-12-31'),
      assignee_id: testUserId1,
      priority: 'low',
      status: 'todo'
    });

    // Filter for non-existent status
    const filter: TaskFilter = { status: 'escalated' };
    const results = await getUserTasks(testUserId1, filter);

    expect(results).toHaveLength(0);
  });

  it('should return empty array when user has no tasks', async () => {
    testUserId1 = await createTestUser({
      email: 'user1@example.com',
      name: 'Test User 1',
      role: 'user'
    });

    const results = await getUserTasks(testUserId1);

    expect(results).toHaveLength(0);
  });

  it('should return empty array for non-existent user', async () => {
    const nonExistentUserId = 99999;
    const results = await getUserTasks(nonExistentUserId);

    expect(results).toHaveLength(0);
  });
});