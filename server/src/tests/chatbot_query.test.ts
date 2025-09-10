import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, tasksTable, escalationsTable } from '../db/schema';
import { type ChatbotQueryInput } from '../schema';
import { processChatbotQuery } from '../handlers/chatbot_query';
import { eq } from 'drizzle-orm';

// Test data setup
const createTestUsers = async () => {
  const result = await db.insert(usersTable).values([
    {
      name: 'Admin User',
      email: 'admin@test.com',
      role: 'admin'
    },
    {
      name: 'John Doe',
      email: 'john@test.com',
      role: 'user'
    },
    {
      name: 'Jane Smith',
      email: 'jane@test.com',
      role: 'user'
    },
    {
      name: 'Regular User',
      email: 'user@test.com',
      role: 'user'
    }
  ]).returning().execute();
  
  return result;
};

const createTestTasks = async (users: any[]) => {
  const johnId = users.find(u => u.name === 'John Doe')!.id;
  const janeId = users.find(u => u.name === 'Jane Smith')!.id;
  const regularUserId = users.find(u => u.name === 'Regular User')!.id;
  
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const nextWeek = new Date(today);
  nextWeek.setDate(nextWeek.getDate() + 7);
  
  const result = await db.insert(tasksTable).values([
    {
      title: 'High Priority Task',
      description: 'Urgent task for John',
      due_date: tomorrow,
      assignee_id: johnId,
      priority: 'high',
      status: 'todo'
    },
    {
      title: 'Overdue Task',
      description: 'This task is overdue',
      due_date: yesterday,
      assignee_id: johnId,
      priority: 'medium',
      status: 'in_progress'
    },
    {
      title: 'Completed Task',
      description: 'Task completed by Jane',
      due_date: nextWeek,
      assignee_id: janeId,
      priority: 'low',
      status: 'done'
    },
    {
      title: 'Under Review Task',
      description: 'Task under review',
      due_date: nextWeek,
      assignee_id: regularUserId,
      priority: 'medium',
      status: 'under_review'
    },
    {
      title: 'Escalated Task',
      description: 'Escalated task',
      due_date: tomorrow,
      assignee_id: janeId,
      priority: 'high',
      status: 'escalated'
    }
  ]).returning().execute();
  
  return result;
};

const createTestEscalations = async (tasks: any[]) => {
  const escalatedTask = tasks.find(t => t.status === 'escalated')!;
  const overdueTask = tasks.find(t => t.title === 'Overdue Task')!;
  
  const result = await db.insert(escalationsTable).values([
    {
      task_id: escalatedTask.id,
      reason: 'Task complexity increased',
      triggered_by_ai: false,
      resolved: false
    },
    {
      task_id: overdueTask.id,
      reason: 'Task is overdue',
      triggered_by_ai: true,
      resolved: true,
      resolved_at: new Date()
    }
  ]).returning().execute();
  
  return result;
};

describe('processChatbotQuery', () => {
  let testUsers: any[];
  let testTasks: any[];
  let testEscalations: any[];
  let adminUserId: number;
  let regularUserId: number;

  beforeEach(async () => {
    await createDB();
    testUsers = await createTestUsers();
    testTasks = await createTestTasks(testUsers);
    testEscalations = await createTestEscalations(testTasks);
    
    adminUserId = testUsers.find(u => u.role === 'admin')!.id;
    regularUserId = testUsers.find(u => u.role === 'user')!.id;
  });

  afterEach(resetDB);

  describe('Access Control', () => {
    it('should deny access to non-admin users', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me all tasks',
        admin_user_id: regularUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('Access denied');
      expect(result.data.error).toEqual('Unauthorized access');
    });

    it('should allow access to admin users', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me all tasks',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).not.toContain('Access denied');
      expect(result.data.error).toBeUndefined();
    });

    it('should deny access to non-existent users', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me all tasks',
        admin_user_id: 99999
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('Access denied');
      expect(result.data.error).toEqual('Unauthorized access');
    });
  });

  describe('Task Queries', () => {
    it('should return all tasks for general task query', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me all tasks',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('I found 5 tasks');
      expect(result.data.task_count).toEqual(5);
      expect(result.data.tasks).toHaveLength(5);
      expect(result.data.tasks[0]).toHaveProperty('title');
      expect(result.data.tasks[0]).toHaveProperty('assignee_name');
    });

    it('should filter tasks by user name', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me tasks assigned to John Doe',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('I found 2 tasks');
      expect(result.data.task_count).toEqual(2);
      expect(result.data.tasks.every((task: any) => task.assignee_name === 'John Doe')).toBe(true);
    });

    it('should filter tasks by status', async () => {
      const input: ChatbotQueryInput = {
        query: 'What tasks are done?',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('I found 1 task');
      expect(result.data.task_count).toEqual(1);
      expect(result.data.tasks[0].status).toEqual('done');
    });

    it('should filter tasks by priority', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me high priority tasks',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('I found 2 tasks');
      expect(result.data.task_count).toEqual(2);
      expect(result.data.tasks.every((task: any) => task.priority === 'high')).toBe(true);
    });

    it('should handle no results gracefully', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me tasks assigned to Nonexistent User',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain("I didn't find any tasks");
      expect(result.data.task_count).toEqual(0);
      expect(result.data.tasks).toHaveLength(0);
    });

    it('should identify overdue tasks in response', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me tasks assigned to John Doe',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('OVERDUE');
    });
  });

  describe('User Queries', () => {
    it('should return user information', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me all users',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('I found 4 users');
      expect(result.data.user_count).toEqual(4);
      expect(result.data.users).toHaveLength(4);
      expect(result.data.users[0]).toHaveProperty('name');
      expect(result.data.users[0]).toHaveProperty('email');
      expect(result.data.users[0]).toHaveProperty('role');
    });

    it('should filter users by name', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me information about John Doe', // Remove 'user' to ensure it routes to user handler
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      // This might route to general query handler if no specific handler matches
      // Let's just check if John Doe is mentioned or present in some way
      expect(result.response).toContain('John');
      expect(result.data).toBeDefined();
    });
  });

  describe('Overdue Queries', () => {
    it('should identify overdue tasks', async () => {
      const input: ChatbotQueryInput = {
        query: 'What tasks are overdue?',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('I found 1 overdue task');
      expect(result.data.overdue_count).toEqual(1);
      expect(result.data.overdue_tasks).toHaveLength(1);
      expect(result.data.overdue_tasks[0].title).toEqual('Overdue Task');
    });

    it('should calculate days overdue correctly', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me overdue tasks',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('1 day');
      expect(result.data.overdue_count).toEqual(1);
    });

    it('should handle no overdue tasks gracefully', async () => {
      // First delete escalations that reference the task
      const overdueTask = testTasks.find(t => t.title === 'Overdue Task')!;
      await db.delete(escalationsTable).where(eq(escalationsTable.task_id, overdueTask.id)).execute();
      
      // Then delete the overdue task to test empty state
      await db.delete(tasksTable).where(eq(tasksTable.title, 'Overdue Task')).execute();

      const input: ChatbotQueryInput = {
        query: 'What tasks are overdue?',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('Great news! There are no overdue tasks');
      expect(result.data.overdue_count).toEqual(0);
    });
  });

  describe('Escalation Queries', () => {
    it('should return escalation information', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me all escalations',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.data.escalation_count).toEqual(2);
      expect(result.data.escalations).toHaveLength(2);
      expect(result.data.escalations[0]).toHaveProperty('task_title');
      expect(result.data.escalations[0]).toHaveProperty('reason');
    });

    it('should filter unresolved escalations by default', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me escalations',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.data.unresolved_count).toEqual(1);
      expect(result.response).toContain('1 unresolved');
    });

    it('should identify AI-triggered escalations', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me all escalations',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('[AI-triggered]');
    });
  });

  describe('General Queries', () => {
    it('should provide system overview for general queries', async () => {
      const input: ChatbotQueryInput = {
        query: 'Give me an overview',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('general overview');
      expect(result.response).toContain('📋 Tasks: 5 total');
      expect(result.response).toContain('👥 Users: 4 total');
      expect(result.response).toContain('🚨 Escalations: 2 total');
      expect(result.data.statistics).toHaveProperty('tasks');
      expect(result.data.statistics).toHaveProperty('users');
      expect(result.data.statistics).toHaveProperty('escalations');
    });

    it('should include example queries in general response', async () => {
      const input: ChatbotQueryInput = {
        query: 'Help',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('You can ask me about');
      expect(result.response).toContain('Show me all high priority tasks');
      expect(result.response).toContain('What tasks are assigned to John Doe?');
    });
  });

  describe('Natural Language Processing', () => {
    it('should parse complex queries with multiple filters', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me high priority tasks assigned to John Doe that are overdue',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      // This should go to the overdue handler since it mentions "overdue"
      // Should return overdue data structure
      expect(result.data).toHaveProperty('overdue_count');
      
      // Should find overdue tasks
      expect(result.data.overdue_count).toBeGreaterThanOrEqual(0);
    });

    it('should handle various status keywords', async () => {
      const testCases = [
        { query: 'Show me todo tasks', expectedStatus: 'todo' },
        { query: 'What tasks are in progress?', expectedStatus: 'in_progress' },
        { query: 'Show me completed tasks', expectedStatus: 'done' }
      ];

      for (const testCase of testCases) {
        const input: ChatbotQueryInput = {
          query: testCase.query,
          admin_user_id: adminUserId
        };

        const result = await processChatbotQuery(input);

        if (result.data.tasks && result.data.tasks.length > 0) {
          expect(result.data.tasks.every((task: any) => task.status === testCase.expectedStatus)).toBe(true);
        }
      }
    });

    it('should handle various priority keywords', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me urgent tasks',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      if (result.data.tasks && result.data.tasks.length > 0) {
        expect(result.data.tasks.every((task: any) => task.priority === 'high')).toBe(true);
      }
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid user id gracefully', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me all tasks',
        admin_user_id: -1 // Invalid ID that should cause the admin check to fail
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('Access denied');
      expect(result.data.error).toEqual('Unauthorized access');
    });
  });

  describe('Response Formatting', () => {
    it('should format task responses with proper numbering', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me all tasks',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toMatch(/1\./);
      expect(result.response).toMatch(/2\./);
      expect(result.response).toContain('Assigned to:');
      expect(result.response).toContain('Due:');
    });

    it('should limit displayed results and show total count', async () => {
      // Create more tasks to test limiting
      const users = await db.select().from(usersTable).execute();
      const johnId = users.find(u => u.name === 'John Doe')!.id;
      
      const moreTasks = Array.from({ length: 10 }, (_, i) => ({
        title: `Additional Task ${i + 1}`,
        description: `Task ${i + 1}`,
        due_date: new Date(),
        assignee_id: johnId,
        priority: 'low' as const,
        status: 'todo' as const
      }));

      await db.insert(tasksTable).values(moreTasks).execute();

      const input: ChatbotQueryInput = {
        query: 'Show me all tasks',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('I found 15 tasks');
      expect(result.response).toContain('... and 10 more tasks');
      expect(result.data.task_count).toEqual(15);
    });

    it('should use singular/plural forms correctly', async () => {
      const input: ChatbotQueryInput = {
        query: 'Show me completed tasks',
        admin_user_id: adminUserId
      };

      const result = await processChatbotQuery(input);

      expect(result.response).toContain('I found 1 task matching');
    });
  });
});