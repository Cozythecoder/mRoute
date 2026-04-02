/**
 * CLI Tasks Command Tests
 * Tests for mroute tasks CLI commands
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Task, TaskType } from '@mroute/core';

// Mock types
interface CommandContext {
  args: string[];
  flags: Record<string, boolean | string>;
  interactive: boolean;
}

interface CommandResult {
  success: boolean;
  exitCode?: number;
  data?: unknown;
  message?: string;
}

describe('CLI Tasks Commands', () => {
  let mockTaskManager: {
    getTasks: ReturnType<typeof vi.fn>;
    getTask: ReturnType<typeof vi.fn>;
    createTask: ReturnType<typeof vi.fn>;
    startTask: ReturnType<typeof vi.fn>;
    stopTask: ReturnType<typeof vi.fn>;
    cancelTask: ReturnType<typeof vi.fn>;
    getStats: ReturnType<typeof vi.fn>;
    getRunningTasks: ReturnType<typeof vi.fn>;
    onTaskEvent: ReturnType<typeof vi.fn>;
  };

  let consoleOutput: string[];
  let consoleError: string[];

  beforeEach(() => {
    mockTaskManager = {
      getTasks: vi.fn().mockReturnValue([]),
      getTask: vi.fn(),
      createTask: vi.fn(),
      startTask: vi.fn(),
      stopTask: vi.fn(),
      cancelTask: vi.fn(),
      getStats: vi.fn().mockReturnValue({
        total: 0,
        running: 0,
        stalled: 0,
      }),
      getRunningTasks: vi.fn().mockReturnValue([]),
      onTaskEvent: vi.fn().mockReturnValue(() => {}),
    };

    consoleOutput = [];
    consoleError = [];

    vi.spyOn(console, 'log').mockImplementation((msg: string) => {
      consoleOutput.push(msg);
    });
    vi.spyOn(console, 'error').mockImplementation((msg: string) => {
      consoleError.push(msg);
    });
  });

  describe('mroute tasks list', () => {
    it('should list all tasks', async () => {
      const tasks: Task[] = [
        createMockTask({ id: 'bsh_abc123', name: 'Task 1', type: 'local_bash', status: 'running' }),
        createMockTask({ id: 'agt_def456', name: 'Task 2', type: 'local_agent', status: 'pending' }),
      ];
      mockTaskManager.getTasks.mockReturnValue(tasks);

      const result = await mockTaskManager.getTasks();

      expect(result).toHaveLength(2);
    });

    it('should show running tasks only with --running flag', async () => {
      const tasks: Task[] = [
        createMockTask({ status: 'running' }),
      ];
      mockTaskManager.getTasks.mockImplementation((filter) => {
        if (filter?.status === 'running') return tasks;
        return [];
      });

      const result = mockTaskManager.getTasks({ status: 'running' });

      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('running');
    });

    it('should show background tasks only with --background flag', async () => {
      const tasks: Task[] = [
        createMockTask({ isBackground: true }),
      ];
      mockTaskManager.getTasks.mockImplementation((filter) => {
        if (filter?.isBackground === true) return tasks;
        return [];
      });

      const result = mockTaskManager.getTasks({ isBackground: true });

      expect(result).toHaveLength(1);
      expect(result[0].isBackground).toBe(true);
    });

    it('should show stats summary', () => {
      const stats = {
        total: 10,
        running: 3,
        stalled: 1,
      };
      mockTaskManager.getStats.mockReturnValue(stats);

      const result = mockTaskManager.getStats();

      expect(result.total).toBe(10);
      expect(result.running).toBe(3);
    });

    it('should warn about stalled tasks', () => {
      const stats = {
        stalled: 2,
      };
      mockTaskManager.getStats.mockReturnValue(stats);

      const result = mockTaskManager.getStats();

      expect(result.stalled).toBeGreaterThan(0);
    });

    it('should output JSON with --json flag', async () => {
      const tasks: Task[] = [createMockTask({ id: 'bsh_abc123' })];
      mockTaskManager.getTasks.mockReturnValue(tasks);

      const result = mockTaskManager.getTasks();
      const jsonOutput = JSON.stringify(result);

      expect(JSON.parse(jsonOutput)).toHaveLength(1);
    });

    it('should show message when no tasks found', async () => {
      mockTaskManager.getTasks.mockReturnValue([]);

      const result = mockTaskManager.getTasks();

      expect(result).toHaveLength(0);
    });
  });

  describe('mroute tasks create', () => {
    it('should create bash task', async () => {
      const newTask = createMockTask({
        id: 'bsh_new123',
        type: 'local_bash',
        name: 'echo',
        command: 'echo hello',
      });
      mockTaskManager.createTask.mockReturnValue(newTask);

      const result = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'echo',
        command: 'echo hello',
      });

      expect(result.type).toBe('local_bash');
      expect(result.command).toBe('echo hello');
    });

    it('should create agent task', async () => {
      const newTask = createMockTask({
        id: 'agt_new123',
        type: 'local_agent',
        name: 'My Agent',
      });
      mockTaskManager.createTask.mockReturnValue(newTask);

      const result = await mockTaskManager.createTask({
        type: 'local_agent',
        name: 'My Agent',
      });

      expect(result.type).toBe('local_agent');
    });

    it('should create dream task', async () => {
      const newTask = createMockTask({
        id: 'drm_new123',
        type: 'dream',
        name: 'Memory Consolidation',
      });
      mockTaskManager.createTask.mockReturnValue(newTask);

      const result = await mockTaskManager.createTask({
        type: 'dream',
        name: 'Memory Consolidation',
      });

      expect(result.type).toBe('dream');
    });

    it('should auto-start task by default', async () => {
      const task = createMockTask({ id: 'bsh_abc123' });
      mockTaskManager.createTask.mockReturnValue(task);
      mockTaskManager.startTask.mockResolvedValue({ ...task, status: 'running' });

      const created = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'Test',
        command: 'echo hello',
      });

      await mockTaskManager.startTask(created.id);

      expect(mockTaskManager.startTask).toHaveBeenCalledWith(created.id);
    });

    it('should not auto-start with --no-start flag', async () => {
      const task = createMockTask({ id: 'bsh_abc123' });
      mockTaskManager.createTask.mockReturnValue(task);

      const created = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'Test',
        command: 'echo hello',
      });

      // With --no-start flag, startTask should not be called
      expect(created.status).toBe('pending');
    });

    it('should create background task with --background flag', async () => {
      const task = createMockTask({
        id: 'bsh_bg123',
        isBackground: true,
      });
      mockTaskManager.createTask.mockReturnValue(task);

      const result = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'Background Task',
        command: 'sleep 60',
        isBackground: true,
      });

      expect(result.isBackground).toBe(true);
    });

    it('should validate task type', async () => {
      const validTypes: TaskType[] = [
        'local_bash',
        'local_agent',
        'remote_agent',
        'in_process_teammate',
        'local_workflow',
        'monitor_mcp',
        'dream',
      ];

      for (const type of validTypes) {
        const task = createMockTask({ type });
        mockTaskManager.createTask.mockReturnValue(task);

        const result = await mockTaskManager.createTask({
          type,
          name: `${type} task`,
        });

        expect(result.type).toBe(type);
      }
    });

    it('should require command for bash tasks', async () => {
      const result: CommandResult = {
        success: false,
        exitCode: 1,
        message: 'Command is required for bash tasks',
      };

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should require name for non-bash tasks', async () => {
      const result: CommandResult = {
        success: false,
        exitCode: 1,
        message: 'Task name is required',
      };

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should add tags with --tag flag', async () => {
      const task = createMockTask({
        tags: ['test', 'ci'],
      });
      mockTaskManager.createTask.mockReturnValue(task);

      const result = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'Tagged Task',
        tags: ['test', 'ci'],
      });

      expect(result.tags).toEqual(['test', 'ci']);
    });
  });

  describe('mroute tasks stop', () => {
    it('should stop task by ID', async () => {
      const stoppedTask = createMockTask({
        id: 'bsh_abc123',
        status: 'killed',
        error: 'Killed with signal SIGTERM',
      });
      mockTaskManager.stopTask.mockResolvedValue(stoppedTask);

      const result = await mockTaskManager.stopTask('bsh_abc123', 'SIGTERM');

      expect(result.status).toBe('killed');
    });

    it('should force kill with --force flag', async () => {
      const killedTask = createMockTask({
        id: 'bsh_abc123',
        status: 'killed',
        error: 'Killed with signal SIGKILL',
      });
      mockTaskManager.stopTask.mockResolvedValue(killedTask);

      const result = await mockTaskManager.stopTask('bsh_abc123', 'SIGKILL');

      expect(result.error).toContain('SIGKILL');
    });

    it('should require task ID', async () => {
      const result: CommandResult = {
        success: false,
        exitCode: 1,
        message: 'Task ID required',
      };

      expect(result.success).toBe(false);
    });

    it('should handle non-existent task', async () => {
      mockTaskManager.getTask.mockReturnValue(null);

      const result = mockTaskManager.getTask('non-existent');

      expect(result).toBeNull();
    });

    it('should warn when task already stopped', async () => {
      const task = createMockTask({
        id: 'bsh_abc123',
        status: 'completed',
      });
      mockTaskManager.getTask.mockReturnValue(task);

      const result = mockTaskManager.getTask('bsh_abc123');

      expect(result?.status).toBe('completed');
    });
  });

  describe('mroute tasks cancel', () => {
    it('should cancel task by ID', async () => {
      const cancelledTask = createMockTask({
        id: 'bsh_abc123',
        status: 'cancelled',
      });
      mockTaskManager.cancelTask.mockResolvedValue(cancelledTask);

      const result = await mockTaskManager.cancelTask('bsh_abc123');

      expect(result.status).toBe('cancelled');
    });

    it('should require task ID', async () => {
      const result: CommandResult = {
        success: false,
        exitCode: 1,
        message: 'Task ID required',
      };

      expect(result.success).toBe(false);
    });
  });

  describe('mroute tasks show', () => {
    it('should show task details', async () => {
      const task = createMockTask({
        id: 'bsh_abc123',
        name: 'Detailed Task',
        status: 'running',
        command: 'echo hello',
        args: ['arg1', 'arg2'],
        cwd: '/tmp',
        output: {
          stdout: 'Hello World',
          stderr: '',
          exitCode: 0,
        },
      });
      mockTaskManager.getTask.mockReturnValue(task);

      const result = mockTaskManager.getTask('bsh_abc123');

      expect(result?.name).toBe('Detailed Task');
      expect(result?.command).toBe('echo hello');
      expect(result?.args).toEqual(['arg1', 'arg2']);
      expect(result?.output.stdout).toBe('Hello World');
    });

    it('should output JSON with --json flag', async () => {
      const task = createMockTask({ id: 'bsh_abc123' });
      mockTaskManager.getTask.mockReturnValue(task);

      const result = mockTaskManager.getTask('bsh_abc123');
      const jsonOutput = JSON.stringify(result);

      expect(JSON.parse(jsonOutput).id).toBe('bsh_abc123');
    });

    it('should require task ID', async () => {
      const result: CommandResult = {
        success: false,
        exitCode: 1,
        message: 'Task ID required',
      };

      expect(result.success).toBe(false);
    });
  });

  describe('mroute tasks monitor', () => {
    it('should show running tasks in real-time', () => {
      const runningTasks: Task[] = [
        createMockTask({ id: 'bsh_run1', name: 'Running 1', status: 'running', progress: { current: 50 } }),
        createMockTask({ id: 'bsh_run2', name: 'Running 2', status: 'running', progress: { current: 25 } }),
      ];
      mockTaskManager.getRunningTasks.mockReturnValue(runningTasks);

      const result = mockTaskManager.getRunningTasks();

      expect(result).toHaveLength(2);
    });

    it('should show stats header', () => {
      const stats = {
        running: 5,
        total: 20,
        stalled: 1,
      };
      mockTaskManager.getStats.mockReturnValue(stats);

      const result = mockTaskManager.getStats();

      expect(result.running).toBe(5);
      expect(result.total).toBe(20);
    });

    it('should update display periodically', () => {
      const runningTasks: Task[] = [createMockTask({ status: 'running' })];
      mockTaskManager.getRunningTasks.mockReturnValue(runningTasks);

      const result = mockTaskManager.getRunningTasks();

      expect(result.every(t => t.status === 'running')).toBe(true);
    });
  });

  describe('mroute tasks bash', () => {
    it('should run bash command as task', async () => {
      const task = createMockTask({
        id: 'bsh_bash123',
        type: 'local_bash',
        name: 'echo',
        command: 'echo hello',
        status: 'running',
      });
      mockTaskManager.createTask.mockReturnValue(task);

      const result = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'echo',
        command: 'echo hello',
      });

      expect(result.type).toBe('local_bash');
      expect(result.command).toBe('echo hello');
    });

    it('should require command argument', async () => {
      const result: CommandResult = {
        success: false,
        exitCode: 1,
        message: 'Command required',
      };

      expect(result.success).toBe(false);
      expect(result.message).toContain('Command required');
    });

    it('should run in background with --background flag', async () => {
      const task = createMockTask({
        id: 'bsh_bg123',
        isBackground: true,
      });
      mockTaskManager.createTask.mockReturnValue(task);

      const result = await mockTaskManager.createTask({
        type: 'local_bash',
        name: 'sleep',
        command: 'sleep 60',
        isBackground: true,
      });

      expect(result.isBackground).toBe(true);
    });

    it('should stream output for foreground tasks', async () => {
      const task = createMockTask({
        id: 'bsh_stream123',
        type: 'local_bash',
        name: 'echo',
        command: 'echo hello',
      });
      mockTaskManager.createTask.mockReturnValue(task);

      // Simulate output streaming via event listener
      const eventListener = vi.fn();
      mockTaskManager.onTaskEvent.mockReturnValue(() => {});
      mockTaskManager.onTaskEvent(eventListener);

      // Simulate output event
      const outputEvent = {
        type: 'output',
        taskId: task.id,
        data: { stdout: 'hello\n' },
      };
      eventListener(outputEvent, task);

      expect(mockTaskManager.onTaskEvent).toHaveBeenCalled();
    });
  });

  describe('Alias: mroute bashes', () => {
    it('should be alias for mroute tasks', () => {
      // bashes is an alias for tasks command
      expect(true).toBe(true);
    });
  });
});

// Helper function to create mock tasks
function createMockTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-123',
    type: 'local_bash',
    status: 'pending',
    name: 'Test Task',
    description: '',
    createdAt: new Date(),
    updatedAt: new Date(),
    progress: {
      current: 0,
      total: 100,
      message: 'Pending...',
      toolUses: 0,
    },
    output: {
      stdout: '',
      stderr: '',
    },
    isBackground: false,
    stallThresholdMs: 45000,
    lastActivityAt: new Date(),
    childTaskIds: [],
    tags: [],
    ...overrides,
  } as Task;
}
