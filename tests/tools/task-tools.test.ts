/**
 * Task Tools Tests
 * Tests for TaskCreateTool, TaskListTool, TaskUpdateTool, and TaskStopTool
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  TaskCreateTool,
  TaskListTool,
  TaskUpdateTool,
  TaskStopTool,
  toolRegistry,
  createToolExecutor,
  DEFAULT_PERMISSIONS,
} from '@mroute/core';

describe('Task Tools', () => {
  let executor: ReturnType<typeof createToolExecutor>;

  beforeEach(() => {
    executor = createToolExecutor({
      workspaceRoot: '/tmp',
      permissions: {
        ...DEFAULT_PERMISSIONS,
        manageTasks: true,
      },
    });

    toolRegistry.register(new TaskCreateTool());
    toolRegistry.register(new TaskListTool());
    toolRegistry.register(new TaskUpdateTool());
    toolRegistry.register(new TaskStopTool());
  });

  afterEach(() => {
    toolRegistry.unregister('taskcreatetool');
    toolRegistry.unregister('tasklisttool');
    toolRegistry.unregister('taskupdatetool');
    toolRegistry.unregister('taskstoptool');
  });

  describe('TaskCreateTool', () => {
    it('should create a task with subject and description', async () => {
      const result = await executor.execute('TaskCreateTool', {
        subject: 'Implement authentication',
        description: 'Add JWT-based authentication system',
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('task_created');
      expect(result.result?.subject).toBe('Implement authentication');
      expect(result.result?.description).toBe('Add JWT-based authentication system');
      expect(result.result?.status).toBe('pending');
      expect(result.result?.taskId).toMatch(/^task-\d+-/);
    });

    it('should create a task with metadata', async () => {
      const result = await executor.execute('TaskCreateTool', {
        subject: 'Fix critical bug',
        description: 'Fix the production issue',
        metadata: {
          priority: 'high',
          assignee: 'developer1',
          tags: ['bug', 'urgent'],
        },
      });

      expect(result.success).toBe(true);
      expect(result.result?.metadata).toEqual({
        priority: 'high',
        assignee: 'developer1',
        tags: ['bug', 'urgent'],
      });
    });

    it('should generate unique task IDs', async () => {
      const result1 = await executor.execute('TaskCreateTool', {
        subject: 'Task 1',
        description: 'First task',
      });

      // Small delay to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));

      const result2 = await executor.execute('TaskCreateTool', {
        subject: 'Task 2',
        description: 'Second task',
      });

      expect(result1.result?.taskId).not.toBe(result2.result?.taskId);
    });

    it('should include created timestamp', async () => {
      const before = Date.now();

      const result = await executor.execute('TaskCreateTool', {
        subject: 'Timestamp test',
        description: 'Check timestamp',
      });

      const after = Date.now();
      const createdAt = new Date(result.result?.createdAt).getTime();

      expect(createdAt).toBeGreaterThanOrEqual(before);
      expect(createdAt).toBeLessThanOrEqual(after);
    });

    it('should fail without manage tasks permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: {
          ...DEFAULT_PERMISSIONS,
          manageTasks: false,
        },
      });

      const result = await restrictedExecutor.execute('TaskCreateTool', {
        subject: 'Test',
        description: 'Test task',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should not require approval', () => {
      const tool = new TaskCreateTool();
      expect(tool.definition.requiresApproval).toBe(false);
      expect(tool.definition.dangerous).toBe(false);
    });

    it('should report progress during creation', async () => {
      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { ...DEFAULT_PERMISSIONS, manageTasks: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('TaskCreateTool', {
        subject: 'Progress test',
        description: 'Test progress',
      });

      expect(progressStages).toContain('creating');
      expect(progressStages).toContain('complete');
    });

    it('should work with aliases', async () => {
      const result1 = await executor.execute('task_create', {
        subject: 'Alias test 1',
        description: 'Test',
      });

      const result2 = await executor.execute('create_task', {
        subject: 'Alias test 2',
        description: 'Test',
      });

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
    });

    it('should validate required fields', async () => {
      const result = await executor.execute('TaskCreateTool', {
        description: 'Missing subject',
      });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should handle empty metadata', async () => {
      const result = await executor.execute('TaskCreateTool', {
        subject: 'No metadata',
        description: 'Test without metadata',
      });

      expect(result.success).toBe(true);
      expect(result.result?.metadata).toBeUndefined();
    });
  });

  describe('TaskListTool', () => {
    it('should list all tasks', async () => {
      const result = await executor.execute('TaskListTool', {});

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('task_list');
      expect(result.result?.tasks).toBeDefined();
      expect(result.result?.total).toBeDefined();
      expect(result.result?.limit).toBeDefined();
      expect(result.result?.offset).toBeDefined();
    });

    it('should filter by status', async () => {
      const result = await executor.execute('TaskListTool', {
        status: 'pending',
      });

      expect(result.success).toBe(true);
      expect(result.result?.status).toBe('pending');
    });

    it('should respect limit and offset', async () => {
      const result = await executor.execute('TaskListTool', {
        limit: 10,
        offset: 5,
      });

      expect(result.success).toBe(true);
      expect(result.result?.limit).toBe(10);
      expect(result.result?.offset).toBe(5);
    });

    it('should use default values when not specified', async () => {
      const result = await executor.execute('TaskListTool', {});

      expect(result.success).toBe(true);
      expect(result.result?.status).toBe('all');
      expect(result.result?.limit).toBe(50);
      expect(result.result?.offset).toBe(0);
    });

    it('should fail without manage tasks permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: {
          ...DEFAULT_PERMISSIONS,
          manageTasks: false,
        },
      });

      const result = await restrictedExecutor.execute('TaskListTool', {});

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should work with aliases', async () => {
      const result1 = await executor.execute('task_list', {});
      const result2 = await executor.execute('list_tasks', {});
      const result3 = await executor.execute('tasks', {});

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
      expect(result3.success).toBe(true);
    });

    it('should report progress', async () => {
      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { ...DEFAULT_PERMISSIONS, manageTasks: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('TaskListTool', {});

      expect(progressStages).toContain('fetching');
      expect(progressStages).toContain('complete');
    });
  });

  describe('TaskUpdateTool', () => {
    it('should update task status', async () => {
      const result = await executor.execute('TaskUpdateTool', {
        taskId: 'task-123',
        status: 'in_progress',
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('task_updated');
      expect(result.result?.taskId).toBe('task-123');
      expect(result.result?.updated).toBe(true);
      expect(result.result?.changes).toContain('status: in_progress');
      expect(result.result?.newStatus).toBe('in_progress');
    });

    it('should update multiple fields', async () => {
      const result = await executor.execute('TaskUpdateTool', {
        taskId: 'task-456',
        status: 'completed',
        subject: 'Updated Subject',
        description: 'Updated Description',
        metadata: { priority: 'low' },
      });

      expect(result.success).toBe(true);
      expect(result.result?.updated).toBe(true);
      expect(result.result?.changes).toContain('status: completed');
      expect(result.result?.changes).toContain('subject');
      expect(result.result?.changes).toContain('description');
      expect(result.result?.changes).toContain('metadata');
    });

    it('should report no changes when nothing updated', async () => {
      const result = await executor.execute('TaskUpdateTool', {
        taskId: 'task-789',
      });

      expect(result.success).toBe(true);
      expect(result.result?.updated).toBe(false);
      expect(result.result?.changes).toHaveLength(0);
    });

    it('should fail without manage tasks permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: {
          ...DEFAULT_PERMISSIONS,
          manageTasks: false,
        },
      });

      const result = await restrictedExecutor.execute('TaskUpdateTool', {
        taskId: 'task-123',
        status: 'completed',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should validate taskId is required', async () => {
      const result = await executor.execute('TaskUpdateTool', {
        status: 'completed',
      });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should work with aliases', async () => {
      const result1 = await executor.execute('task_update', {
        taskId: 'task-alias-1',
        status: 'in_progress',
      });

      const result2 = await executor.execute('update_task', {
        taskId: 'task-alias-2',
        status: 'completed',
      });

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
    });

    it('should report progress', async () => {
      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { ...DEFAULT_PERMISSIONS, manageTasks: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('TaskUpdateTool', {
        taskId: 'task-progress',
        status: 'completed',
      });

      expect(progressStages).toContain('updating');
      expect(progressStages).toContain('complete');
    });
  });

  describe('TaskStopTool', () => {
    it('should stop a task', async () => {
      const result = await executor.execute('TaskStopTool', {
        taskId: 'task-123',
        reason: 'No longer needed',
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('task_stopped');
      expect(result.result?.taskId).toBe('task-123');
      expect(result.result?.stopped).toBe(true);
      expect(result.result?.reason).toBe('No longer needed');
    });

    it('should stop without reason', async () => {
      const result = await executor.execute('TaskStopTool', {
        taskId: 'task-456',
      });

      expect(result.success).toBe(true);
      expect(result.result?.stopped).toBe(true);
      expect(result.result?.reason).toBeUndefined();
    });

    it('should fail without manage tasks permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: {
          ...DEFAULT_PERMISSIONS,
          manageTasks: false,
        },
      });

      const result = await restrictedExecutor.execute('TaskStopTool', {
        taskId: 'task-123',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should validate taskId is required', async () => {
      const result = await executor.execute('TaskStopTool', {
        reason: 'Missing taskId',
      });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should work with aliases', async () => {
      const result1 = await executor.execute('task_stop', {
        taskId: 'task-alias-1',
      });

      const result2 = await executor.execute('stop_task', {
        taskId: 'task-alias-2',
      });

      const result3 = await executor.execute('cancel_task', {
        taskId: 'task-alias-3',
      });

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
      expect(result3.success).toBe(true);
    });

    it('should report progress', async () => {
      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { ...DEFAULT_PERMISSIONS, manageTasks: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('TaskStopTool', {
        taskId: 'task-progress',
      });

      expect(progressStages).toContain('stopping');
      expect(progressStages).toContain('complete');
    });
  });

  describe('Task Lifecycle Integration', () => {
    it('should create, list, update, and stop a task', async () => {
      // Create
      const createResult = await executor.execute('TaskCreateTool', {
        subject: 'Lifecycle test',
        description: 'Test full lifecycle',
      });
      expect(createResult.success).toBe(true);
      const taskId = createResult.result?.taskId;

      // List
      const listResult = await executor.execute('TaskListTool', {
        status: 'pending',
      });
      expect(listResult.success).toBe(true);

      // Update
      const updateResult = await executor.execute('TaskUpdateTool', {
        taskId,
        status: 'in_progress',
      });
      expect(updateResult.success).toBe(true);
      expect(updateResult.result?.newStatus).toBe('in_progress');

      // Stop
      const stopResult = await executor.execute('TaskStopTool', {
        taskId,
        reason: 'Completed testing',
      });
      expect(stopResult.success).toBe(true);
      expect(stopResult.result?.stopped).toBe(true);
    });

    it('should execute task tools in sequence', async () => {
      const results = await executor.executeSequence([
        {
          name: 'TaskCreateTool',
          input: { subject: 'Seq 1', description: 'First' },
        },
        {
          name: 'TaskCreateTool',
          input: { subject: 'Seq 2', description: 'Second' },
        },
        {
          name: 'TaskListTool',
          input: {},
        },
      ]);

      expect(results).toHaveLength(3);
      expect(results.every(r => r.success)).toBe(true);
    });

    it('should execute task tools in parallel', async () => {
      const results = await executor.executeParallel([
        { name: 'TaskCreateTool', input: { subject: 'Par 1', description: 'First' } },
        { name: 'TaskCreateTool', input: { subject: 'Par 2', description: 'Second' } },
        { name: 'TaskCreateTool', input: { subject: 'Par 3', description: 'Third' } },
      ]);

      expect(results).toHaveLength(3);
      expect(results.every(r => r.success)).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should provide recoverable flag in errors', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { ...DEFAULT_PERMISSIONS, manageTasks: false },
      });

      const result = await restrictedExecutor.execute('TaskCreateTool', {
        subject: 'Test',
        description: 'Test',
      });

      expect(result.error?.recoverable).toBe(true);
    });

    it('should include execution time in all results', async () => {
      const createResult = await executor.execute('TaskCreateTool', {
        subject: 'Timing test',
        description: 'Test',
      });

      expect(createResult.executionTime).toBeGreaterThanOrEqual(0);

      const listResult = await executor.execute('TaskListTool', {});
      expect(listResult.executionTime).toBeGreaterThanOrEqual(0);
    });

    it('should include requestId in all results', async () => {
      const result = await executor.execute('TaskCreateTool', {
        subject: 'RequestId test',
        description: 'Test',
      });

      expect(result.requestId).toMatch(/^req-/);
    });
  });
});
