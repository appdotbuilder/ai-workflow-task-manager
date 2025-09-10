import { db } from '../db';
import { usersTable, tasksTable, escalationsTable } from '../db/schema';
import { type ChatbotQueryInput, type ChatbotResponse } from '../schema';
import { eq, and, gte, lte, like, desc, asc, SQL, or } from 'drizzle-orm';

interface QueryContext {
  userFilter?: string;
  statusFilter?: string;
  priorityFilter?: string;
  overdueFilter?: boolean;
  escalatedFilter?: boolean;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export async function processChatbotQuery(input: ChatbotQueryInput): Promise<ChatbotResponse> {
  try {
    // Verify admin access
    const adminUser = await db.select()
      .from(usersTable)
      .where(and(
        eq(usersTable.id, input.admin_user_id),
        eq(usersTable.role, 'admin')
      ))
      .execute();

    if (adminUser.length === 0) {
      return {
        response: "Access denied. Only admin users can use the chatbot query system.",
        data: { error: "Unauthorized access" }
      };
    }

    const query = input.query.toLowerCase();
    const context = parseNaturalLanguageQuery(query);
    
    // Route to appropriate handler based on query content
    // Check more specific queries first
    if (query.includes('overdue') || query.includes('late')) {
      return await handleOverdueQuery(context, query);
    }
    
    if (query.includes('escalation') || query.includes('escalated')) {
      return await handleEscalationQuery(context, query);
    }
    
    // Check if it's a task query (assigned to someone, task status, etc)
    if (query.includes('task') || query.includes('assignment') || query.includes('assigned to')) {
      return await handleTaskQuery(context, query);
    }
    
    // Check if it's purely a user query (about user, show users, etc)
    if ((query.includes('user') || query.includes('people') || query.includes('person')) && 
        !query.includes('task') && !query.includes('assigned')) {
      return await handleUserQuery(context, query);
    }
    
    // Default: comprehensive overview
    return await handleGeneralQuery(query);

  } catch (error) {
    console.error('Chatbot query processing failed:', error);
    return {
      response: "I encountered an error while processing your query. Please try rephrasing your question or contact support.",
      data: { error: "Query processing failed" }
    };
  }
}

function parseNaturalLanguageQuery(query: string): QueryContext {
  const context: QueryContext = {};
  
  // Extract user names (simple pattern matching)
  const userMatch = query.match(/(?:assigned to|for|by|user|about) ([a-zA-Z]+ [a-zA-Z]+)/);
  if (userMatch) {
    context.userFilter = userMatch[1];
  }
  
  // Extract status keywords
  if (query.includes('todo') || query.includes('to do')) context.statusFilter = 'todo';
  if (query.includes('in progress') || query.includes('in_progress')) context.statusFilter = 'in_progress';
  if (query.includes('done') || query.includes('completed')) context.statusFilter = 'done';
  if (query.includes('under review') || query.includes('review')) context.statusFilter = 'under_review';
  if (query.includes('escalated')) context.statusFilter = 'escalated';
  
  // Extract priority keywords
  if (query.includes('high priority') || query.includes('urgent')) context.priorityFilter = 'high';
  if (query.includes('medium priority')) context.priorityFilter = 'medium';
  if (query.includes('low priority')) context.priorityFilter = 'low';
  
  // Extract filters
  if (query.includes('overdue') || query.includes('late')) context.overdueFilter = true;
  if (query.includes('escalation') || query.includes('escalated')) context.escalatedFilter = true;
  
  return context;
}

async function handleTaskQuery(context: QueryContext, originalQuery: string): Promise<ChatbotResponse> {
  // Get all tasks with user information
  const allTasks = await db.select({
    id: tasksTable.id,
    title: tasksTable.title,
    description: tasksTable.description,
    due_date: tasksTable.due_date,
    priority: tasksTable.priority,
    status: tasksTable.status,
    assignee_name: usersTable.name,
    assignee_email: usersTable.email,
    created_at: tasksTable.created_at
  })
  .from(tasksTable)
  .innerJoin(usersTable, eq(tasksTable.assignee_id, usersTable.id))
  .orderBy(asc(tasksTable.due_date))
  .execute();

  // Filter results based on context
  let results = allTasks;
  
  if (context.userFilter) {
    results = results.filter(task => 
      task.assignee_name.toLowerCase().includes(context.userFilter!.toLowerCase())
    );
  }
  
  if (context.statusFilter) {
    results = results.filter(task => task.status === context.statusFilter);
  }
  
  if (context.priorityFilter) {
    results = results.filter(task => task.priority === context.priorityFilter);
  }
  
  if (context.overdueFilter) {
    const now = new Date();
    results = results.filter(task => task.due_date < now);
  }
  
  // Generate response based on results
  let response = "";
  if (results.length === 0) {
    response = "I didn't find any tasks matching your criteria.";
  } else {
    const taskWord = results.length === 1 ? 'task' : 'tasks';
    response = `I found ${results.length} ${taskWord} matching your query:\n\n`;
    
    results.slice(0, 5).forEach((task, index) => {
      const overdueText = task.due_date < new Date() ? ' (OVERDUE)' : '';
      response += `${index + 1}. "${task.title}" - ${task.status} priority: ${task.priority}${overdueText}\n`;
      response += `   Assigned to: ${task.assignee_name}\n`;
      response += `   Due: ${task.due_date.toLocaleDateString()}\n\n`;
    });
    
    if (results.length > 5) {
      response += `... and ${results.length - 5} more tasks.`;
    }
  }
  
  return {
    response,
    data: {
      query: originalQuery,
      task_count: results.length,
      tasks: results
    }
  };
}

async function handleUserQuery(context: QueryContext, originalQuery: string): Promise<ChatbotResponse> {
  // Get all users
  let users = await db.select({
    id: usersTable.id,
    name: usersTable.name,
    email: usersTable.email,
    role: usersTable.role,
    created_at: usersTable.created_at
  })
  .from(usersTable)
  .orderBy(usersTable.name)
  .execute();

  // Filter users based on context
  if (context.userFilter) {
    users = users.filter(user => 
      user.name.toLowerCase().includes(context.userFilter!.toLowerCase())
    );
  }
  
  // Get task counts for each user
  const userTaskCounts: Array<{assignee_id: number, total_tasks: number, overdue_tasks: number}> = [];
  
  for (const user of users) {
    const userTasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.assignee_id, user.id))
      .execute();
    
    const overdueCount = userTasks.filter(task => task.due_date < new Date()).length;
    
    userTaskCounts.push({
      assignee_id: user.id,
      total_tasks: userTasks.length,
      overdue_tasks: overdueCount
    });
  }
  
  let response = "";
  if (users.length === 0) {
    response = "I didn't find any users matching your criteria.";
  } else {
    response = `I found ${users.length} user${users.length === 1 ? '' : 's'}:\n\n`;
    
    users.forEach((user, index) => {
      const taskCount = userTaskCounts.find(tc => tc.assignee_id === user.id);
      response += `${index + 1}. ${user.name} (${user.role})\n`;
      response += `   Email: ${user.email}\n`;
      if (taskCount) {
        response += `   Tasks: ${taskCount.total_tasks} total, ${taskCount.overdue_tasks} overdue\n`;
      }
      response += '\n';
    });
  }
  
  return {
    response,
    data: {
      query: originalQuery,
      user_count: users.length,
      users: users.map(user => ({
        ...user,
        task_stats: userTaskCounts.find(tc => tc.assignee_id === user.id)
      }))
    }
  };
}

async function handleEscalationQuery(context: QueryContext, originalQuery: string): Promise<ChatbotResponse> {
  // Get all escalations with task and user information
  const escalations = await db.select({
    escalation_id: escalationsTable.id,
    task_id: escalationsTable.task_id,
    task_title: tasksTable.title,
    reason: escalationsTable.reason,
    triggered_by_ai: escalationsTable.triggered_by_ai,
    resolved: escalationsTable.resolved,
    created_at: escalationsTable.created_at,
    resolved_at: escalationsTable.resolved_at,
    assignee_name: usersTable.name
  })
  .from(escalationsTable)
  .innerJoin(tasksTable, eq(escalationsTable.task_id, tasksTable.id))
  .innerJoin(usersTable, eq(tasksTable.assignee_id, usersTable.id))
  .orderBy(desc(escalationsTable.created_at))
  .execute();

  // Filter based on query context
  let filteredEscalations = escalations;
  if (!originalQuery.includes('all') && !originalQuery.includes('resolved')) {
    filteredEscalations = escalations.filter(e => !e.resolved);
  }
  
  let response = "";
  if (filteredEscalations.length === 0) {
    response = "I didn't find any escalations matching your criteria.";
  } else {
    const unresolvedCount = filteredEscalations.filter(e => !e.resolved).length;
    response = `I found ${filteredEscalations.length} escalation${filteredEscalations.length === 1 ? '' : 's'} (${unresolvedCount} unresolved):\n\n`;
    
    filteredEscalations.slice(0, 5).forEach((escalation, index) => {
      const status = escalation.resolved ? 'RESOLVED' : 'OPEN';
      const aiTag = escalation.triggered_by_ai ? ' [AI-triggered]' : '';
      response += `${index + 1}. "${escalation.task_title}" - ${status}${aiTag}\n`;
      response += `   Assigned to: ${escalation.assignee_name}\n`;
      response += `   Reason: ${escalation.reason}\n`;
      response += `   Created: ${escalation.created_at.toLocaleDateString()}\n\n`;
    });
    
    if (filteredEscalations.length > 5) {
      response += `... and ${filteredEscalations.length - 5} more escalations.`;
    }
  }
  
  return {
    response,
    data: {
      query: originalQuery,
      escalation_count: filteredEscalations.length,
      unresolved_count: filteredEscalations.filter(e => !e.resolved).length,
      escalations: filteredEscalations
    }
  };
}

async function handleOverdueQuery(context: QueryContext, originalQuery: string): Promise<ChatbotResponse> {
  // Get overdue tasks
  const overdueTasks = await db.select({
    id: tasksTable.id,
    title: tasksTable.title,
    due_date: tasksTable.due_date,
    priority: tasksTable.priority,
    status: tasksTable.status,
    assignee_name: usersTable.name,
    assignee_email: usersTable.email
  })
  .from(tasksTable)
  .innerJoin(usersTable, eq(tasksTable.assignee_id, usersTable.id))
  .orderBy(asc(tasksTable.due_date))
  .execute();

  // Filter to only overdue tasks
  const now = new Date();
  const filteredTasks = overdueTasks.filter(task => task.due_date < now);
  
  let response = "";
  if (filteredTasks.length === 0) {
    response = "Great news! There are no overdue tasks at the moment.";
  } else {
    response = `I found ${filteredTasks.length} overdue task${filteredTasks.length === 1 ? '' : 's'}:\n\n`;
    
    filteredTasks.slice(0, 10).forEach((task, index) => {
      const daysPast = Math.floor((now.getTime() - task.due_date.getTime()) / (1000 * 60 * 60 * 24));
      response += `${index + 1}. "${task.title}" - ${daysPast} day${daysPast === 1 ? '' : 's'} overdue\n`;
      response += `   Priority: ${task.priority} | Status: ${task.status}\n`;
      response += `   Assigned to: ${task.assignee_name}\n`;
      response += `   Was due: ${task.due_date.toLocaleDateString()}\n\n`;
    });
    
    if (filteredTasks.length > 10) {
      response += `... and ${filteredTasks.length - 10} more overdue tasks.`;
    }
  }
  
  return {
    response,
    data: {
      query: originalQuery,
      overdue_count: filteredTasks.length,
      overdue_tasks: filteredTasks
    }
  };
}

async function handleGeneralQuery(originalQuery: string): Promise<ChatbotResponse> {
  // Get general statistics
  const [allTasks, allUsers, allEscalations] = await Promise.all([
    db.select().from(tasksTable).execute(),
    db.select().from(usersTable).execute(),
    db.select().from(escalationsTable).execute()
  ]);
  
  const now = new Date();
  const taskStats = {
    total: allTasks.length,
    todo: allTasks.filter(t => t.status === 'todo').length,
    in_progress: allTasks.filter(t => t.status === 'in_progress').length,
    done: allTasks.filter(t => t.status === 'done').length,
    overdue: allTasks.filter(t => t.due_date < now).length
  };
  
  const userStats = {
    total: allUsers.length,
    admins: allUsers.filter(u => u.role === 'admin').length,
    users: allUsers.filter(u => u.role === 'user').length
  };
  
  const escalationStats = {
    total: allEscalations.length,
    unresolved: allEscalations.filter(e => !e.resolved).length
  };
  
  const response = `Here's a general overview of your system:\n\n` +
    `📋 Tasks: ${taskStats.total} total\n` +
    `   • ${taskStats.todo} to do\n` +
    `   • ${taskStats.in_progress} in progress\n` +
    `   • ${taskStats.done} completed\n` +
    `   • ${taskStats.overdue} overdue\n\n` +
    `👥 Users: ${userStats.total} total\n` +
    `   • ${userStats.admins} admins\n` +
    `   • ${userStats.users} regular users\n\n` +
    `🚨 Escalations: ${escalationStats.total} total, ${escalationStats.unresolved} unresolved\n\n` +
    `You can ask me about specific tasks, users, or workflow status. For example:\n` +
    `• "Show me all high priority tasks"\n` +
    `• "What tasks are assigned to John Doe?"\n` +
    `• "Which tasks are overdue?"`;
  
  return {
    response,
    data: {
      query: originalQuery,
      statistics: {
        tasks: taskStats,
        users: userStats,
        escalations: escalationStats
      }
    }
  };
}