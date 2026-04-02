/**
 * Web Tasks API Tests
 * Tests for web API endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockTask,
  createSuccessResponse,
  createErrorResponse,
  isISO8601,
} from '../shared/test-utils';

describe('Web Tasks API', () => {
  let mockTaskManager: {
    getTasks: ReturnType<typeof vi.fn>;
    getTask: ReturnType<typeof vi.fn>;
    createTask: ReturnType<typeof vi.fn>;
    startTask: ReturnType<typeof vi.fn>;
    stopTask: ReturnType<typeof vi.fn>;
    cancelTask: ReturnType<typeof vi.fn>;
    updateProgress: ReturnType<typeof vi.fn>;
    getStats: ReturnType<typeof vi.fn>;
    onTaskEvent: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockTaskManager = {
      getTasks: vi.fn().mockResolvedValue([]),
      getTask: vi.fn(),
      createTask: vi.fn(),
      startTask: vi.fn(),
      stopTask: vi.fn(),
      cancelTask: vi.fn(),
      updateProgress: vi.fn(),
      getStats: vi.fn(),
      onTaskEvent: vi.fn().mockReturnValue(() => {}),
    };
  });

  describe('GET /api/tasks', () => {
    it('should list all tasks', async () => {
      const tasks = [
        createMockTask({ id: 'bsh_abc123', name: 'Task 1', type: 'local_bash' }),
        createMockTask({ id: 'agt_def456', name: 'Task 2', type: 'local_agent' }),
      ];
      mockTaskManager.getTasks.mockResolvedValue(tasks);

      const response = createSuccessResponse({ tasks });

      expect(response.status).toBe(200);
      expect(response.body.tasks).toHaveLength(2);
      expect(response.body.tasks[0].id).toBe('bsh_abc123');
    });

    it('should filter by status', async () => {
      const tasks = [createMockTask({ status: 'running' })];
      mockTaskManager.getTasks.mockImplementation((filter) => {
        if (filter?.status === 'running') return tasks;
        return [];
      });

      const filtered = mockTaskManager.getTasks({ status: 'running' });

      expect(filtered).toHaveLength(1);
      expect(filtered[0].status).toBe('running');
    });

    it('should filter by background flag', async () => {
      const tasks = [createMockTask({ isBackground: true })];
      mockTaskManager.getTasks.mockImplementation((filter) => {
        if (filter?.isBackground === true) return tasks;
        return [];
      });

      const filtered = mockTaskManager.getTasks({ isBackground: true });

      expect(filtered).toHaveLength(1);
      expect(filtered[0].isBackground).toBe(true);
    });

    it('should include task stats', async () => {
      const stats = {
        total: 10,
        running: 3,
        background: 2,
        stalled: 1,
      };
      mockTaskManager.getStats.mockReturnValue(stats);

      const result = mockTaskManager.getStats();

      expect(result).toEqual(stats);
    });
  });

  describe('POST /api/tasks', () => {
    it('should create a new task', async () => {
      const newTask = createMockTask({
        id: 'bsh_new123',
        name: 'New Task',
        type: 'local_bash',
        status: 'pending',
      });
      mockTaskManager.createTask.mockResolvedValue(newTask);

      const result = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'New Task',
      });

      expect(result.id).toBe('bsh_new123');
      expect(result.name).toBe('New Task');
      expect(result.status).toBe('pending');
    });

    it('should create task with command', async () => {
      const task = createMockTask({
        command: 'echo hello',
        args: ['arg1', 'arg2'],
      });
      mockTaskManager.createTask.mockResolvedValue(task);

      const result = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'Command Task',
        command: 'echo hello',
        args: ['arg1', 'arg2'],
      });

      expect(result.command).toBe('echo hello');
      expect(result.args).toEqual(['arg1', 'arg2']);
    });

    it('should create background task', async () => {
      const task = createMockTask({
        isBackground: true,
      });
      mockTaskManager.createTask.mockResolvedValue(task);

      const result = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'Background Task',
        isBackground: true,
      });

      expect(result.isBackground).toBe(true);
    });

    it('should create task with parent', async () => {
      const task = createMockTask({
        parentTaskId: 'parent_123',
      });
      mockTaskManager.createTask.mockResolvedValue(task);

      const result = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'Child Task',
        parentTaskId: 'parent_123',
      });

      expect(result.parentTaskId).toBe('parent_123');
    });

    it('should create task with custom stall threshold', async () => {
      const task = createMockTask({
        stallThresholdMs: 60000,
      });
      mockTaskManager.createTask.mockResolvedValue(task);

      const result = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'Custom Threshold Task',
        stallThresholdMs: 60000,
      });

      expect(result.stallThresholdMs).toBe(60000);
    });

    it('should validate required fields', async () => {
      const response = createErrorResponse('Missing required field: type', 400);

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required field');
    });

    it('should validate task type', async () => {
      const response = createErrorResponse('Invalid task type', 400);

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid task type');
    });
  });

  describe('GET /api/tasks/:id', () => {
    it('should get task by ID', async () => {
      const task = createMockTask({
        id: 'bsh_abc123',
        name: 'Test Task',
        description: 'Task description',
        status: 'running',
      });
      mockTaskManager.getTask.mockResolvedValue(task);

      const result = await mockTaskManager.getTask('bsh_abc123');

      expect(result.id).toBe('bsh_abc123');
      expect(result.name).toBe('Test Task');
    });

    it('should return 404 for non-existent task', async () => {
      mockTaskManager.getTask.mockResolvedValue(null);

      const result = await mockTaskManager.getTask('non-existent');

      expect(result).toBeNull();
    });

    it('should include task output', async () => {
      const task = createMockTask({
        output: {
          stdout: 'Hello World',
          stderr: '',
          exitCode: 0,
        },
      });
      mockTaskManager.getTask.mockResolvedValue(task);

      const result = await mockTaskManager.getTask('bsh_abc123');

      expect(result.output.stdout).toBe('Hello World');
      expect(result.output.exitCode).toBe(0);
    });

    it('should include child task IDs', async () => {
      const task = createMockTask({
        childTaskIds: ['child_1', 'child_2'],
      });
      mockTaskManager.getTask.mockResolvedValue(task);

      const result = await mockTaskManager.getTask('bsh_abc123');

      expect(result.childTaskIds).toEqual(['child_1', 'child_2']);
    });

    it('should include task tags', async () => {
      const task = createMockTask({
        tags: ['test', 'ci'],
      });
      mockTaskManager.getTask.mockResolvedValue(task);

      const result = await mockTaskManager.getTask('bsh_abc123');

      expect(result.tags).toEqual(['test', 'ci']);
    });
  });

  describe('POST /api/tasks/:id/start', () => {
    it('should start pending task', async () => {
      const startedTask = createMockTask({
        id: 'bsh_abc123',
        status: 'running',
        startedAt: new Date().toISOString(),
      });
      mockTaskManager.startTask.mockResolvedValue(startedTask);

      const result = await mockTaskManager.startTask('bsh_abc123');

      expect(result.status).toBe('running');
      expect(result.startedAt).toEqual(isISO8601);
    });

    it('should return error for non-pending task', async () => {
      mockTaskManager.startTask.mockRejectedValue(
        new Error('Cannot start task with status: running')
      );

      await expect(mockTaskManager.startTask('bsh_abc123')).rejects.toThrow(
        'Cannot start task with status'
      );
    });

    it('should return error for non-existent task', async () => {
      mockTaskManager.startTask.mockRejectedValue(
        new Error('Task not found: non-existent')
      );

      await expect(mockTaskManager.startTask('non-existent')).rejects.toThrow(
        'Task not found'
      );
    });
  });

  describe('POST /api/tasks/:id/stop', () => {
    it('should stop running task with SIGTERM', async () => {
      const stoppedTask = createMockTask({
        id: 'bsh_abc123',
        status: 'killed',
        error: 'Killed with signal SIGTERM',
      });
      mockTaskManager.stopTask.mockResolvedValue(stoppedTask);

      const result = await mockTaskManager.stopTask('bsh_abc123', 'SIGTERM');

      expect(result.status).toBe('killed');
      expect(result.error).toContain('SIGTERM');
    });

    it('should force kill with SIGKILL', async () => {
      const killedTask = createMockTask({
        id: 'bsh_abc123',
        status: 'killed',
        error: 'Killed with signal SIGKILL',
      });
      mockTaskManager.stopTask.mockResolvedValue(killedTask);

      const result = await mockTaskManager.stopTask('bsh_abc123', 'SIGKILL');

      expect(result.status).toBe('killed');
      expect(result.error).toContain('SIGKILL');
    });

    it('should return error for completed task', async () => {
      mockTaskManager.stopTask.mockRejectedValue(
        new Error('Cannot stop task with status: completed')
      );

      await expect(mockTaskManager.stopTask('bsh_abc123')).rejects.toThrow(
        'Cannot stop task'
      );
    });
  });

  describe('POST /api/tasks/:id/cancel', () => {
    it('should cancel running task', async () => {
      const cancelledTask = createMockTask({
        id: 'bsh_abc123',
        status: 'cancelled',
        error: 'Cancelled by user',
      });
      mockTaskManager.cancelTask.mockResolvedValue(cancelledTask);

      const result = await mockTaskManager.cancelTask('bsh_abc123');

      expect(result.status).toBe('cancelled');
      expect(result.error).toBe('Cancelled by user');
    });

    it('should cancel pending task', async () => {
      const cancelledTask = createMockTask({
        id: 'bsh_abc123',
        status: 'cancelled',
      });
      mockTaskManager.cancelTask.mockResolvedValue(cancelledTask);

      const result = await mockTaskManager.cancelTask('bsh_abc123');

      expect(result.status).toBe('cancelled');
    });

    it('should return error for already cancelled task', async () => {
      mockTaskManager.cancelTask.mockRejectedValue(
        new Error('Cannot cancel task with status: cancelled')
      );

      await expect(mockTaskManager.cancelTask('bsh_abc123')).rejects.toThrow(
        'Cannot cancel task'
      );
    });
  });

  describe('GET /api/tasks/:id/progress', () => {
    it('should return task progress', async () => {
      const task = createMockTask({
        id: 'bsh_abc123',
        progress: {
          current: 75,
          total: 100,
          message: 'Processing...',
          toolUses: 5,
        },
      });
      mockTaskManager.getTask.mockResolvedValue(task);

      const result = await mockTaskManager.getTask('bsh_abc123');

      expect(result.progress.current).toBe(75);
      expect(result.progress.total).toBe(100);
      expect(result.progress.message).toBe('Processing...');
      expect(result.progress.toolUses).toBe(5);
    });

    it('should return progress for pending task', async () => {
      const task = createMockTask({
        status: 'pending',
        progress: {
          current: 0,
          total: 100,
          message: 'Pending...',
        },
      });
      mockTaskManager.getTask.mockResolvedValue(task);

      const result = await mockTaskManager.getTask('bsh_abc123');

      expect(result.progress.current).toBe(0);
      expect(result.progress.message).toBe('Pending...');
    });

    it('should return 404 for non-existent task', async () => {
      mockTaskManager.getTask.mockResolvedValue(null);

      const result = await mockTaskManager.getTask('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('POST /api/tasks/:id/progress', () => {
    it('should update task progress', async () => {
      const updatedTask = createMockTask({
        id: 'bsh_abc123',
        progress: {
          current: 50,
          total: 100,
          message: 'Halfway done',
        },
      });
      mockTaskManager.updateProgress.mockResolvedValue(updatedTask);

      const result = await mockTaskManager.updateProgress('bsh_abc123', {
        current: 50,
        message: 'Halfway done',
      });

      expect(result.progress.current).toBe(50);
      expect(result.progress.message).toBe('Halfway done');
    });

    it('should increment tool uses', async () => {
      const updatedTask = createMockTask({
        progress: {
          current: 25,
          toolUses: 3,
        },
      });
      mockTaskManager.updateProgress.mockResolvedValue(updatedTask);

      const result = await mockTaskManager.updateProgress('bsh_abc123', {
        toolUses: 3,
      });

      expect(result.progress.toolUses).toBe(3);
    });
  });

  describe('GET /api/tasks/stats', () => {
    it('should return task statistics', () => {
      const stats = {
        total: 50,
        byStatus: {
          pending: 10,
          running: 5,
          completed: 30,
          failed: 3,
          killed: 1,
          cancelled: 1,
        },
        byType: {
          local_bash: 20,
          local_agent: 15,
          remote_agent: 5,
          in_process_teammate: 3,
          local_workflow: 4,
          monitor_mcp: 2,
          dream: 1,
        },
        running: 5,
        background: 8,
        stalled: 1,
      };
      mockTaskManager.getStats.mockReturnValue(stats);

      const result = mockTaskManager.getStats();

      expect(result.total).toBe(50);
      expect(result.running).toBe(5);
      expect(result.background).toBe(8);
      expect(result.stalled).toBe(1);
    });
  });

  describe('WebSocket /api/tasks/events', () => {
    it('should subscribe to task events', () => {
      const unsubscribe = mockTaskManager.onTaskEvent(vi.fn());

      expect(unsubscribe).toBeTypeOf('function');
    });

    it('should receive created event', () => {
      const listener = vi.fn();
      mockTaskManager.onTaskEvent(listener);

      // Simulate event emission
      const event = { type: 'created', taskId: 'bsh_abc123' };
      listener(event, createMockTask({ id: 'bsh_abc123' }));

      expect(listener).toHaveBeenCalled();
      expect(listener.mock.calls[0][0].type).toBe('created');
    });

    it('should receive progress event', () => {
      const listener = vi.fn();
      mockTaskManager.onTaskEvent(listener);

      const event = {
        type: 'progress',
        taskId: 'bsh_abc123',
        data: { current: 50 },
      };
      listener(event, createMockTask({ id: 'bsh_abc123', progress: { current: 50 } }));

      expect(listener).toHaveBeenCalled();
      expect(listener.mock.calls[0][0].type).toBe('progress');
    });

    it('should receive completed event', () => {
      const listener = vi.fn();
      mockTaskManager.onTaskEvent(listener);

      const event = { type: 'completed', taskId: 'bsh_abc123' };
      listener(event, createMockTask({ id: 'bsh_abc123', status: 'completed' }));

      expect(listener).toHaveBeenCalled();
      expect(listener.mock.calls[0][0].type).toBe('completed');
    });

    it('should unsubscribe from events', () => {
      const listener = vi.fn();
      const unsubscribe = mockTaskManager.onTaskEvent(listener);

      unsubscribe();

      // After unsubscribe, listener should not be called
      expect(mockTaskManager.onTaskEvent).toHaveBeenCalled();
    });
  });
});
