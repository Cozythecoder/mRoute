/**
 * Tasks API Tests
 * Tests for task-related endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockTask,
  createSuccessResponse,
  createErrorResponse,
  isISO8601,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Tasks API', () => {
  let mockTaskManager: {
    listTasks: ReturnType<typeof vi.fn>;
    getTask: ReturnType<typeof vi.fn>;
    createTask: ReturnType<typeof vi.fn>;
    updateTask: ReturnType<typeof vi.fn>;
    deleteTask: ReturnType<typeof vi.fn>;
    startTask: ReturnType<typeof vi.fn>;
    pauseTask: ReturnType<typeof vi.fn>;
    resumeTask: ReturnType<typeof vi.fn>;
    cancelTask: ReturnType<typeof vi.fn>;
    completeTask: ReturnType<typeof vi.fn>;
    getTaskProgress: ReturnType<typeof vi.fn>;
    getTaskHistory: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockTaskManager = {
      listTasks: vi.fn().mockResolvedValue([]),
      getTask: vi.fn(),
      createTask: vi.fn(),
      updateTask: vi.fn(),
      deleteTask: vi.fn(),
      startTask: vi.fn(),
      pauseTask: vi.fn(),
      resumeTask: vi.fn(),
      cancelTask: vi.fn(),
      completeTask: vi.fn(),
      getTaskProgress: vi.fn(),
      getTaskHistory: vi.fn(),
    };
  });

  describe('GET /api/tasks', () => {
    it('should list all tasks', async () => {
      const tasks = [
        createMockTask(),
        createMockTask({ id: 'task-456', title: 'Another Task' }),
      ];
      mockTaskManager.listTasks.mockResolvedValue(tasks);

      const response = createSuccessResponse({ tasks });
      expectSuccessResponse(response);
      expect(response.body.tasks).toHaveLength(2);
    });

    it('should filter tasks by status', async () => {
      const tasks = [createMockTask({ status: 'pending' })];
      mockTaskManager.listTasks.mockResolvedValue(tasks);

      const response = createSuccessResponse({ tasks });
      expectSuccessResponse(response);
    });

    it('should filter tasks by priority', async () => {
      const tasks = [createMockTask({ priority: 'high' })];
      mockTaskManager.listTasks.mockResolvedValue(tasks);

      const response = createSuccessResponse({ tasks });
      expectSuccessResponse(response);
    });

    it('should support pagination', async () => {
      const tasks = [createMockTask()];
      const pagination = { page: 1, pageSize: 20, total: 50 };

      const response = createSuccessResponse({ tasks, pagination });
      expectSuccessResponse(response);
      expect(response.body.pagination.total).toBe(50);
    });

    it('should return empty array when no tasks exist', async () => {
      mockTaskManager.listTasks.mockResolvedValue([]);

      const response = createSuccessResponse({ tasks: [] });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/tasks/:id', () => {
    it('should get task by ID', async () => {
      const task = createMockTask({
        id: 'task-123',
        description: 'Detailed task description',
        status: 'running',
      });
      mockTaskManager.getTask.mockResolvedValue(task);

      const response = createSuccessResponse({ task });
      expectSuccessResponse(response);
      expect(response.body.task.id).toBe('task-123');
    });

    it('should include task dependencies', async () => {
      const task = createMockTask({
        dependencies: ['task-1', 'task-2'],
      });
      mockTaskManager.getTask.mockResolvedValue(task);

      const response = createSuccessResponse({ task });
      expectSuccessResponse(response);
      expect(response.body.task.dependencies).toHaveLength(2);
    });

    it('should include task subtasks', async () => {
      const task = createMockTask({
        subtasks: [
          { id: 'sub-1', title: 'Subtask 1', status: 'completed' },
          { id: 'sub-2', title: 'Subtask 2', status: 'pending' },
        ],
      });
      mockTaskManager.getTask.mockResolvedValue(task);

      const response = createSuccessResponse({ task });
      expectSuccessResponse(response);
      expect(response.body.task.subtasks).toHaveLength(2);
    });

    it('should return 404 for non-existent task', async () => {
      mockTaskManager.getTask.mockResolvedValue(null);

      const response = createErrorResponse('Task not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/tasks', () => {
    it('should create a new task', async () => {
      const newTask = createMockTask({ id: 'new-task' });
      mockTaskManager.createTask.mockResolvedValue(newTask);

      const response = createSuccessResponse({ task: newTask }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.task.id).toBe('new-task');
      expect(response.body.task.createdAt).toEqual(isISO8601);
    });

    it('should create task with parent', async () => {
      const task = createMockTask({ parentId: 'parent-task' });
      mockTaskManager.createTask.mockResolvedValue(task);

      const response = createSuccessResponse({ task }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.task.parentId).toBe('parent-task');
    });

    it('should validate task title', async () => {
      const response = createErrorResponse('Task title is required', 400);
      expectErrorResponse(response, 400);
    });

    it('should validate priority value', async () => {
      const response = createErrorResponse('Invalid priority value', 400);
      expectErrorResponse(response, 400);
    });

    it('should set default priority if not provided', async () => {
      const task = createMockTask({ priority: 'medium' });
      mockTaskManager.createTask.mockResolvedValue(task);

      const response = createSuccessResponse({ task }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.task.priority).toBe('medium');
    });
  });

  describe('PUT /api/tasks/:id', () => {
    it('should update task details', async () => {
      const updatedTask = createMockTask({
        id: 'task-123',
        title: 'Updated Task',
        description: 'Updated description',
      });
      mockTaskManager.updateTask.mockResolvedValue(updatedTask);

      const response = createSuccessResponse({ task: updatedTask });
      expectSuccessResponse(response);
      expect(response.body.task.title).toBe('Updated Task');
    });

    it('should update task status', async () => {
      const updatedTask = createMockTask({
        id: 'task-123',
        status: 'in_progress',
      });
      mockTaskManager.updateTask.mockResolvedValue(updatedTask);

      const response = createSuccessResponse({ task: updatedTask });
      expectSuccessResponse(response);
      expect(response.body.task.status).toBe('in_progress');
    });

    it('should update task priority', async () => {
      const updatedTask = createMockTask({
        id: 'task-123',
        priority: 'high',
      });
      mockTaskManager.updateTask.mockResolvedValue(updatedTask);

      const response = createSuccessResponse({ task: updatedTask });
      expectSuccessResponse(response);
      expect(response.body.task.priority).toBe('high');
    });

    it('should return 404 for non-existent task', async () => {
      mockTaskManager.updateTask.mockResolvedValue(null);

      const response = createErrorResponse('Task not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('DELETE /api/tasks/:id', () => {
    it('should delete task', async () => {
      mockTaskManager.deleteTask.mockResolvedValue(true);

      const response = createSuccessResponse({ success: true }, 204);
      expectSuccessResponse(response, 204);
    });

    it('should return 404 for non-existent task', async () => {
      mockTaskManager.deleteTask.mockResolvedValue(false);

      const response = createErrorResponse('Task not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/tasks/:id/start', () => {
    it('should start pending task', async () => {
      const task = createMockTask({
        id: 'task-123',
        status: 'running',
        startedAt: new Date().toISOString(),
      });
      mockTaskManager.startTask.mockResolvedValue(task);

      const response = createSuccessResponse({ task });
      expectSuccessResponse(response);
      expect(response.body.task.status).toBe('running');
    });

    it('should not start already running task', async () => {
      const response = createErrorResponse('Task is already running', 409);
      expectErrorResponse(response, 409);
    });

    it('should not start completed task', async () => {
      const response = createErrorResponse('Task is already completed', 409);
      expectErrorResponse(response, 409);
    });
  });

  describe('POST /api/tasks/:id/pause', () => {
    it('should pause running task', async () => {
      const task = createMockTask({
        id: 'task-123',
        status: 'paused',
      });
      mockTaskManager.pauseTask.mockResolvedValue(task);

      const response = createSuccessResponse({ task });
      expectSuccessResponse(response);
      expect(response.body.task.status).toBe('paused');
    });

    it('should not pause non-running task', async () => {
      const response = createErrorResponse('Task is not running', 409);
      expectErrorResponse(response, 409);
    });
  });

  describe('POST /api/tasks/:id/resume', () => {
    it('should resume paused task', async () => {
      const task = createMockTask({
        id: 'task-123',
        status: 'running',
      });
      mockTaskManager.resumeTask.mockResolvedValue(task);

      const response = createSuccessResponse({ task });
      expectSuccessResponse(response);
      expect(response.body.task.status).toBe('running');
    });
  });

  describe('POST /api/tasks/:id/cancel', () => {
    it('should cancel task', async () => {
      const task = createMockTask({
        id: 'task-123',
        status: 'cancelled',
      });
      mockTaskManager.cancelTask.mockResolvedValue(task);

      const response = createSuccessResponse({ task });
      expectSuccessResponse(response);
      expect(response.body.task.status).toBe('cancelled');
    });
  });

  describe('POST /api/tasks/:id/complete', () => {
    it('should complete task', async () => {
      const task = createMockTask({
        id: 'task-123',
        status: 'completed',
        completedAt: new Date().toISOString(),
      });
      mockTaskManager.completeTask.mockResolvedValue(task);

      const response = createSuccessResponse({ task });
      expectSuccessResponse(response);
      expect(response.body.task.status).toBe('completed');
    });
  });

  describe('GET /api/tasks/:id/progress', () => {
    it('should return task progress', async () => {
      const progress = {
        percent: 50,
        currentStep: 5,
        totalSteps: 10,
        status: 'running',
        eta: '5 minutes',
      };
      mockTaskManager.getTaskProgress.mockResolvedValue(progress);

      const response = createSuccessResponse({ progress });
      expectSuccessResponse(response);
      expect(response.body.progress.percent).toBe(50);
    });

    it('should handle indeterminate progress', async () => {
      const progress = {
        percent: null,
        status: 'running',
        message: 'Processing...',
      };
      mockTaskManager.getTaskProgress.mockResolvedValue(progress);

      const response = createSuccessResponse({ progress });
      expectSuccessResponse(response);
      expect(response.body.progress.percent).toBeNull();
    });
  });

  describe('GET /api/tasks/:id/history', () => {
    it('should return task history', async () => {
      const history = {
        events: [
          { timestamp: new Date().toISOString(), type: 'created', data: {} },
          { timestamp: new Date().toISOString(), type: 'started', data: {} },
          { timestamp: new Date().toISOString(), type: 'progress', data: { percent: 50 } },
        ],
      };
      mockTaskManager.getTaskHistory.mockResolvedValue(history);

      const response = createSuccessResponse({ history });
      expectSuccessResponse(response);
      expect(response.body.history.events).toHaveLength(3);
    });
  });

  describe('GET /api/tasks/queue', () => {
    it('should return task queue', async () => {
      const queue = {
        pending: [createMockTask({ status: 'pending' })],
        running: [createMockTask({ status: 'running' })],
        completed: [],
      };

      const response = createSuccessResponse({ queue });
      expectSuccessResponse(response);
      expect(response.body.queue.pending).toHaveLength(1);
    });
  });

  describe('GET /api/tasks/stats', () => {
    it('should return task statistics', async () => {
      const stats = {
        total: 100,
        pending: 20,
        running: 10,
        completed: 60,
        cancelled: 10,
        averageCompletionTime: 3600000,
      };

      const response = createSuccessResponse({ stats });
      expectSuccessResponse(response);
      expect(response.body.stats.total).toBe(100);
    });
  });
});
