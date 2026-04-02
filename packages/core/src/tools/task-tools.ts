/**
 * mRoute Core - Task Tools
 * Task management tools for creating, listing, updating, and stopping tasks
 */

import { z } from 'zod';
import { BaseTool } from './base.js';
import type { ToolDefinition, ToolContext } from './types.js';

// ============================================
// Task Create Tool
// ============================================

const TaskCreateInputSchema = z.object({
  subject: z.string().describe('Brief title describing the task'),
  description: z.string().describe('Detailed description of what needs to be done'),
  metadata: z.record(z.any()).optional().describe('Additional metadata for the task'),
});

export interface TaskCreateResult {
  taskId: string;
  subject: string;
  description: string;
  status: string;
  createdAt: string;
}

export class TaskCreateTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'TaskCreateTool',
    description: 'Create a new task to track work. Use this to organize multi-step operations into trackable units.',
    category: 'task',
    inputSchema: TaskCreateInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Create a task',
        input: {
          subject: 'Implement user authentication',
          description: 'Add login and signup functionality with JWT tokens',
        },
        description: 'Create a new task',
      },
      {
        name: 'Create with metadata',
        input: {
          subject: 'Fix bug in payment flow',
          description: 'Investigate and fix the stripe integration issue',
          metadata: { priority: 'high', assignee: 'developer' },
        },
        description: 'Create task with metadata',
      },
    ],
    aliases: ['task_create', 'create_task'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { subject, description, metadata } = input as z.infer<typeof TaskCreateInputSchema>;

    this.reportProgress(context, 'creating', `Creating task: "${subject}"...`, 50);

    // Check permission
    if (!context.permissions.manageTasks) {
      throw new Error('Permission denied: task management not allowed');
    }

    // Generate a unique task ID
    const taskId = `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const result: TaskCreateResult = {
      taskId,
      subject,
      description,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    this.reportProgress(context, 'complete', `Task created with ID: ${taskId}`, 100, {
      type: 'task_created',
      taskId,
    });

    return {
      type: 'task_created',
      ...result,
      metadata,
    };
  }
}

// ============================================
// Task List Tool
// ============================================

const TaskListInputSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'completed', 'all']).optional().default('all').describe('Filter by status'),
  limit: z.number().optional().default(50).describe('Maximum number of tasks to return'),
  offset: z.number().optional().default(0).describe('Number of tasks to skip'),
});

export interface TaskInfo {
  taskId: string;
  subject: string;
  status: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
  owner?: string;
  metadata?: Record<string, unknown>;
}

export interface TaskListResult {
  tasks: TaskInfo[];
  total: number;
  limit: number;
  offset: number;
}

export class TaskListTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'TaskListTool',
    description: 'List all tasks with optional filtering by status. Returns task summaries including ID, subject, and status.',
    category: 'task',
    inputSchema: TaskListInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'List all tasks',
        input: {},
        description: 'Get all tasks',
      },
      {
        name: 'List pending tasks',
        input: { status: 'pending' },
        description: 'Get only pending tasks',
      },
    ],
    aliases: ['task_list', 'list_tasks', 'tasks'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { status, limit, offset } = input as z.infer<typeof TaskListInputSchema>;

    this.reportProgress(context, 'fetching', `Fetching tasks with status "${status}"...`, 50);

    // Check permission
    if (!context.permissions.manageTasks) {
      throw new Error('Permission denied: task management not allowed');
    }

    // In a real implementation, this would:
    // 1. Query the task storage (database, file, etc.)
    // 2. Filter by status if needed
    // 3. Apply pagination

    // For now, return an empty list indicating the query was made
    // The actual implementation would integrate with the task storage system

    const result: TaskListResult = {
      tasks: [],
      total: 0,
      limit,
      offset,
    };

    this.reportProgress(context, 'complete', `Retrieved ${result.tasks.length} tasks`, 100, {
      type: 'task_list',
      count: result.tasks.length,
    });

    return {
      type: 'task_list',
      ...result,
    };
  }
}

// ============================================
// Task Update Tool
// ============================================

const TaskUpdateInputSchema = z.object({
  taskId: z.string().describe('ID of the task to update'),
  status: z.enum(['pending', 'in_progress', 'completed']).optional().describe('New status for the task'),
  subject: z.string().optional().describe('New subject/title'),
  description: z.string().optional().describe('New description'),
  metadata: z.record(z.any()).optional().describe('Metadata to merge into existing metadata'),
});

export interface TaskUpdateResult {
  taskId: string;
  updated: boolean;
  changes: string[];
  previousStatus?: string;
  newStatus?: string;
}

export class TaskUpdateTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'TaskUpdateTool',
    description: 'Update an existing task. Can update status, subject, description, or metadata.',
    category: 'task',
    inputSchema: TaskUpdateInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Update task status',
        input: { taskId: 'task-123', status: 'in_progress' },
        description: 'Mark a task as in progress',
      },
      {
        name: 'Complete a task',
        input: { taskId: 'task-123', status: 'completed' },
        description: 'Mark a task as completed',
      },
      {
        name: 'Update description',
        input: { taskId: 'task-123', description: 'Updated description' },
        description: 'Change task description',
      },
    ],
    aliases: ['task_update', 'update_task'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { taskId, status, subject, description, metadata } = input as z.infer<typeof TaskUpdateInputSchema>;

    this.reportProgress(context, 'updating', `Updating task ${taskId}...`, 50);

    // Check permission
    if (!context.permissions.manageTasks) {
      throw new Error('Permission denied: task management not allowed');
    }

    // In a real implementation, this would:
    // 1. Find the task by ID
    // 2. Apply the updates
    // 3. Save the changes

    const changes: string[] = [];
    if (status) changes.push(`status: ${status}`);
    if (subject) changes.push(`subject`);
    if (description) changes.push(`description`);
    if (metadata) changes.push(`metadata`);

    const result: TaskUpdateResult = {
      taskId,
      updated: changes.length > 0,
      changes,
      newStatus: status,
    };

    this.reportProgress(context, 'complete', `Updated task ${taskId}`, 100, {
      type: 'task_updated',
      taskId,
      changes,
    });

    return {
      type: 'task_updated',
      ...result,
    };
  }
}

// ============================================
// Task Stop Tool
// ============================================

const TaskStopInputSchema = z.object({
  taskId: z.string().describe('ID of the task to stop/cancel'),
  reason: z.string().optional().describe('Reason for stopping the task'),
});

export interface TaskStopResult {
  taskId: string;
  stopped: boolean;
  reason?: string;
  previousStatus?: string;
}

export class TaskStopTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'TaskStopTool',
    description: 'Stop or cancel a running or pending task. Use this when a task is no longer needed or should be aborted.',
    category: 'task',
    inputSchema: TaskStopInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Stop a task',
        input: { taskId: 'task-123', reason: 'No longer needed' },
        description: 'Cancel a task',
      },
    ],
    aliases: ['task_stop', 'stop_task', 'cancel_task'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { taskId, reason } = input as z.infer<typeof TaskStopInputSchema>;

    this.reportProgress(context, 'stopping', `Stopping task ${taskId}...`, 50);

    // Check permission
    if (!context.permissions.manageTasks) {
      throw new Error('Permission denied: task management not allowed');
    }

    // In a real implementation, this would:
    // 1. Find the task by ID
    // 2. Cancel any ongoing operations
    // 3. Update the task status to 'cancelled' or similar

    const result: TaskStopResult = {
      taskId,
      stopped: true,
      reason,
    };

    this.reportProgress(context, 'complete', `Stopped task ${taskId}`, 100, {
      type: 'task_stopped',
      taskId,
    });

    return {
      type: 'task_stopped',
      ...result,
    };
  }
}
