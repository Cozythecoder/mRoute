/**
 * TaskManager Tests
 * Tests for TaskManager core functionality
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  TaskManager,
  getGlobalTaskManager,
  resetGlobalTaskManager,
  type TaskCreateOptions,
  type TaskType,
} from '@mroute/core';

describe('TaskManager', () => {
  let taskManager: TaskManager;

  beforeEach(() => {
    taskManager = new TaskManager({
      maxCompletedTasks: 100,
      defaultStallThresholdMs: 45000,
      enableEviction: true,
    });
  });

  afterEach(async () => {
    await taskManager.cleanup();
  });

  describe('createTask', () => {
    it('should create a task with ID generation', () => {
      const options: TaskCreateOptions = {
        type: 'local_bash',
        name: 'Test Task',
        command: 'echo hello',
      };

      const task = taskManager.createTask(options);

      expect(task.id).toBeDefined();
      expect(task.id).toMatch(/^bsh_[a-f0-9]{12}$/); // bash tasks have bsh_ prefix
      expect(task.name).toBe('Test Task');
      expect(task.status).toBe('pending');
      expect(task.type).toBe('local_bash');
    });

    it('should generate different IDs for each task type', () => {
      const types: TaskType[] = [
        'local_bash',
        'local_agent',
        'remote_agent',
        'in_process_teammate',
        'local_workflow',
        'monitor_mcp',
        'dream',
      ];

      const prefixMap: Record<TaskType, string> = {
        local_bash: 'bsh',
        local_agent: 'agt',
        remote_agent: 'rem',
        in_process_teammate: 'swm',
        local_workflow: 'wfl',
        monitor_mcp: 'mcp',
        dream: 'drm',
      };

      for (const type of types) {
        const task = taskManager.createTask({
          type,
          name: `${type} task`,
        });

        expect(task.id).toMatch(new RegExp(`^${prefixMap[type]}_[a-f0-9]{12}$`));
      }
    });

    it('should initialize task with default progress', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      expect(task.progress).toEqual({
        current: 0,
        total: 100,
        message: 'Pending...',
        toolUses: 0,
      });
    });

    it('should set default output values', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      expect(task.output).toEqual({
        stdout: '',
        stderr: '',
      });
    });

    it('should set default stall threshold', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      expect(task.stallThresholdMs).toBe(45000);
    });

    it('should allow custom stall threshold', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
        stallThresholdMs: 60000,
      });

      expect(task.stallThresholdMs).toBe(60000);
    });

    it('should set createdAt timestamp', () => {
      const before = new Date();
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });
      const after = new Date();

      expect(task.createdAt).toBeInstanceOf(Date);
      expect(task.createdAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(task.createdAt.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('should set lastActivityAt to createdAt', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      expect(task.lastActivityAt).toEqual(task.createdAt);
    });

    it('should initialize with empty child task IDs', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      expect(task.childTaskIds).toEqual([]);
    });

    it('should initialize with empty tags', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      expect(task.tags).toEqual([]);
    });

    it('should set isBackground flag', () => {
      const bgTask = taskManager.createTask({
        type: 'local_bash',
        name: 'Background Task',
        isBackground: true,
      });

      const fgTask = taskManager.createTask({
        type: 'local_bash',
        name: 'Foreground Task',
        isBackground: false,
      });

      expect(bgTask.isBackground).toBe(true);
      expect(fgTask.isBackground).toBe(false);
    });

    it('should store tags', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
        tags: ['test', 'ci'],
      });

      expect(task.tags).toEqual(['test', 'ci']);
    });

    it('should store metadata', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
        metadata: { key: 'value', number: 42 },
      });

      expect(task.metadata).toEqual({ key: 'value', number: 42 });
    });
  });

  describe('getTask', () => {
    it('should retrieve task by ID', () => {
      const created = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      const retrieved = taskManager.getTask(created.id);

      expect(retrieved).toBeDefined();
      expect(retrieved?.id).toBe(created.id);
    });

    it('should return undefined for non-existent task', () => {
      const retrieved = taskManager.getTask('non-existent-id');

      expect(retrieved).toBeUndefined();
    });
  });

  describe('getAllTasks', () => {
    it('should return all tasks sorted by creation date', async () => {
      const task1 = taskManager.createTask({
        type: 'local_bash',
        name: 'Task 1',
      });

      await new Promise(resolve => setTimeout(resolve, 10));

      const task2 = taskManager.createTask({
        type: 'local_bash',
        name: 'Task 2',
      });

      await new Promise(resolve => setTimeout(resolve, 10));

      const task3 = taskManager.createTask({
        type: 'local_bash',
        name: 'Task 3',
      });

      const all = taskManager.getAllTasks();

      expect(all).toHaveLength(3);
      expect(all[0].id).toBe(task3.id);
      expect(all[1].id).toBe(task2.id);
      expect(all[2].id).toBe(task1.id);
    });

    it('should return empty array when no tasks', () => {
      const all = taskManager.getAllTasks();

      expect(all).toEqual([]);
    });
  });

  describe('getTasks with filter', () => {
    beforeEach(async () => {
      // Create tasks with different properties
      taskManager.createTask({ type: 'local_bash', name: 'Bash 1', isBackground: true, tags: ['test'] });
      taskManager.createTask({ type: 'local_agent', name: 'Agent 1', tags: ['test', 'ci'] });
      taskManager.createTask({ type: 'local_bash', name: 'Bash 2', isBackground: false });
      taskManager.createTask({ type: 'dream', name: 'Dream 1' });

      await new Promise(resolve => setTimeout(resolve, 10));
    });

    it('should filter by single status', () => {
      const pending = taskManager.getTasks({ status: 'pending' });

      expect(pending).toHaveLength(4);
    });

    it('should filter by multiple statuses', () => {
      const statuses = ['pending', 'running'];
      const filtered = taskManager.getTasks({ status: statuses });

      expect(filtered).toHaveLength(4);
    });

    it('should filter by single type', () => {
      const bashTasks = taskManager.getTasks({ type: 'local_bash' });

      expect(bashTasks).toHaveLength(2);
      expect(bashTasks.every(t => t.type === 'local_bash')).toBe(true);
    });

    it('should filter by multiple types', () => {
      const types: TaskType[] = ['local_bash', 'dream'];
      const filtered = taskManager.getTasks({ type: types });

      expect(filtered).toHaveLength(3);
    });

    it('should filter by background flag', () => {
      const background = taskManager.getTasks({ isBackground: true });
      const foreground = taskManager.getTasks({ isBackground: false });

      expect(background).toHaveLength(1);
      expect(foreground).toHaveLength(3);
    });

    it('should filter by tags', () => {
      const testTag = taskManager.getTasks({ tags: ['test'] });
      const ciTag = taskManager.getTasks({ tags: ['ci'] });

      expect(testTag).toHaveLength(2);
      expect(ciTag).toHaveLength(1);
    });

    it('should filter by multiple tags (OR logic)', () => {
      const filtered = taskManager.getTasks({ tags: ['test', 'ci'] });

      expect(filtered).toHaveLength(2); // Both test-tagged tasks
    });

    it('should combine multiple filters', () => {
      const filtered = taskManager.getTasks({
        type: 'local_bash',
        isBackground: true,
      });

      expect(filtered).toHaveLength(1);
      expect(filtered[0].name).toBe('Bash 1');
    });
  });

  describe('getRunningTasks', () => {
    it('should return only running tasks', async () => {
      const task1 = taskManager.createTask({
        type: 'local_bash',
        name: 'Task 1',
        command: 'echo hello',
      });

      taskManager.createTask({
        type: 'local_bash',
        name: 'Task 2',
      });

      // Start one task
      await taskManager.startTask(task1.id);

      const running = taskManager.getRunningTasks();

      expect(running).toHaveLength(1);
      expect(running[0].id).toBe(task1.id);
    });
  });

  describe('getBackgroundTasks', () => {
    it('should return only background tasks', () => {
      taskManager.createTask({
        type: 'local_bash',
        name: 'Background Task',
        isBackground: true,
      });

      taskManager.createTask({
        type: 'local_bash',
        name: 'Foreground Task',
        isBackground: false,
      });

      const background = taskManager.getBackgroundTasks();

      expect(background).toHaveLength(1);
      expect(background[0].name).toBe('Background Task');
    });
  });

  describe('getStats', () => {
    it('should return accurate statistics', () => {
      // Create tasks of different types
      taskManager.createTask({ type: 'local_bash', name: 'Bash' });
      taskManager.createTask({ type: 'local_agent', name: 'Agent' });
      taskManager.createTask({ type: 'dream', name: 'Dream', isBackground: true });

      const stats = taskManager.getStats();

      expect(stats.total).toBe(3);
      expect(stats.byStatus.pending).toBe(3);
      expect(stats.byStatus.running).toBe(0);
      expect(stats.byType.local_bash).toBe(1);
      expect(stats.byType.local_agent).toBe(1);
      expect(stats.byType.dream).toBe(1);
      expect(stats.background).toBe(1);
      expect(stats.stalled).toBe(0);
    });

    it('should count running tasks correctly', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Running Task',
        command: 'echo hello',
      });

      await taskManager.startTask(task.id);

      const stats = taskManager.getStats();

      expect(stats.running).toBe(1);
      expect(stats.byStatus.running).toBe(1);
      expect(stats.byStatus.pending).toBe(0);
    });
  });

  describe('updateProgress', () => {
    it('should update task progress', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      taskManager.updateProgress(task.id, {
        current: 50,
        message: 'Halfway done',
      });

      const updated = taskManager.getTask(task.id);

      expect(updated?.progress.current).toBe(50);
      expect(updated?.progress.message).toBe('Halfway done');
    });

    it('should update lastActivityAt on progress update', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      const before = new Date();
      await new Promise(resolve => setTimeout(resolve, 10));

      taskManager.updateProgress(task.id, { current: 50 });

      const updated = taskManager.getTask(task.id);

      expect(updated?.lastActivityAt.getTime()).toBeGreaterThan(before.getTime());
    });

    it('should throw for non-existent task', () => {
      expect(() => {
        taskManager.updateProgress('non-existent', { current: 50 });
      }).toThrow('Task not found');
    });
  });

  describe('appendOutput', () => {
    it('should append stdout', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      taskManager.appendOutput(task.id, { stdout: 'Hello ' });
      taskManager.appendOutput(task.id, { stdout: 'World' });

      const updated = taskManager.getTask(task.id);

      expect(updated?.output.stdout).toBe('Hello World');
    });

    it('should append stderr', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      taskManager.appendOutput(task.id, { stderr: 'Error 1\n' });
      taskManager.appendOutput(task.id, { stderr: 'Error 2' });

      const updated = taskManager.getTask(task.id);

      expect(updated?.output.stderr).toBe('Error 1\nError 2');
    });

    it('should set exit code', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      taskManager.appendOutput(task.id, { exitCode: 0 });

      const updated = taskManager.getTask(task.id);

      expect(updated?.output.exitCode).toBe(0);
    });

    it('should update lastActivityAt', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Test Task',
      });

      const before = new Date();
      await new Promise(resolve => setTimeout(resolve, 10));

      taskManager.appendOutput(task.id, { stdout: 'output' });

      const updated = taskManager.getTask(task.id);

      expect(updated?.lastActivityAt.getTime()).toBeGreaterThan(before.getTime());
    });
  });

  describe('cleanup', () => {
    it('should stop all running tasks', async () => {
      const task1 = taskManager.createTask({
        type: 'local_bash',
        name: 'Task 1',
        command: 'sleep 10',
      });

      const task2 = taskManager.createTask({
        type: 'local_bash',
        name: 'Task 2',
        command: 'sleep 10',
      });

      await taskManager.startTask(task1.id);
      await taskManager.startTask(task2.id);

      expect(taskManager.getRunningTasks()).toHaveLength(2);

      await taskManager.cleanup();

      expect(taskManager.getRunningTasks()).toHaveLength(0);
    });

    it('should clear all tasks', async () => {
      taskManager.createTask({ type: 'local_bash', name: 'Task 1' });
      taskManager.createTask({ type: 'local_bash', name: 'Task 2' });

      expect(taskManager.getAllTasks()).toHaveLength(2);

      await taskManager.cleanup();

      expect(taskManager.getAllTasks()).toHaveLength(0);
    });
  });
});

describe('Global TaskManager', () => {
  afterEach(() => {
    resetGlobalTaskManager();
  });

  it('should return singleton instance', () => {
    const tm1 = getGlobalTaskManager();
    const tm2 = getGlobalTaskManager();

    expect(tm1).toBe(tm2);
  });

  it('should create new instance after reset', () => {
    const tm1 = getGlobalTaskManager();
    resetGlobalTaskManager();
    const tm2 = getGlobalTaskManager();

    expect(tm1).not.toBe(tm2);
  });
});
