/**
 * Task Lifecycle Tests
 * Tests for task status transitions
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  TaskManager,
  type TaskCreateOptions,
} from '@mroute/core';

describe('Task Lifecycle', () => {
  let taskManager: TaskManager;

  beforeEach(() => {
    taskManager = new TaskManager({
      maxCompletedTasks: 100,
      defaultStallThresholdMs: 45000,
    });
  });

  afterEach(async () => {
    await taskManager.cleanup();
  });

  describe('Status: pending → running → completed', () => {
    it('should transition pending to running on start', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Simple Task',
        command: 'echo hello',
      });

      expect(task.status).toBe('pending');
      expect(task.startedAt).toBeUndefined();

      const started = await taskManager.startTask(task.id);

      expect(started.status).toBe('running');
      expect(started.startedAt).toBeInstanceOf(Date);
    });

    it('should transition running to completed on success', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Simple Task',
        command: 'echo hello',
      });

      await taskManager.startTask(task.id);

      // Wait for command to complete
      await new Promise(resolve => setTimeout(resolve, 100));

      const completed = taskManager.getTask(task.id);

      expect(completed?.status).toBe('completed');
      expect(completed?.progress.current).toBe(100);
      expect(completed?.progress.message).toBe('Completed');
      expect(completed?.completedAt).toBeInstanceOf(Date);
    });

    it('should capture stdout on completion', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Echo Task',
        command: 'echo "Hello World"',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      const completed = taskManager.getTask(task.id);

      expect(completed?.output.stdout).toContain('Hello World');
      expect(completed?.output.exitCode).toBe(0);
    });

    it('should not allow starting already running task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Long Task',
        command: 'sleep 1',
      });

      await taskManager.startTask(task.id);

      await expect(taskManager.startTask(task.id)).rejects.toThrow(
        'Cannot start task with status: running'
      );
    });

    it('should not allow starting completed task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Quick Task',
        command: 'echo done',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      await expect(taskManager.startTask(task.id)).rejects.toThrow(
        'Cannot start task with status: completed'
      );
    });
  });

  describe('Status: pending → running → failed', () => {
    it('should transition to failed on non-zero exit code', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Failing Task',
        command: 'exit 1',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      const failed = taskManager.getTask(task.id);

      expect(failed?.status).toBe('failed');
      expect(failed?.error).toContain('exited with code 1');
      expect(failed?.completedAt).toBeInstanceOf(Date);
    });

    it('should capture stderr on failure', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Stderr Task',
        command: 'echo "error message" >&2 && exit 1',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      const failed = taskManager.getTask(task.id);

      expect(failed?.output.stderr).toContain('error message');
      expect(failed?.output.exitCode).toBe(1);
    });

    it('should handle command not found', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Bad Command',
        command: 'this-command-does-not-exist-12345',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      const failed = taskManager.getTask(task.id);

      expect(failed?.status).toBe('failed');
    });

    it('should fail if no command specified', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'No Command Task',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 50));

      const failed = taskManager.getTask(task.id);

      expect(failed?.status).toBe('failed');
      expect(failed?.error).toBe('No command specified');
    });
  });

  describe('Task Cancellation', () => {
    it('should cancel a pending task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Pending Task',
        command: 'echo hello',
      });

      expect(task.status).toBe('pending');

      const cancelled = await taskManager.cancelTask(task.id);

      expect(cancelled.status).toBe('cancelled');
      expect(cancelled.error).toBe('Cancelled by user');
      expect(cancelled.completedAt).toBeInstanceOf(Date);
    });

    it('should cancel a running task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Long Running Task',
        command: 'sleep 10',
      });

      await taskManager.startTask(task.id);
      expect(taskManager.getTask(task.id)?.status).toBe('running');

      const cancelled = await taskManager.cancelTask(task.id);

      expect(cancelled.status).toBe('cancelled');
      expect(cancelled.error).toBe('Cancelled by user');
    });

    it('should not cancel already completed task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Quick Task',
        command: 'echo done',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      await expect(taskManager.cancelTask(task.id)).rejects.toThrow(
        'Cannot cancel task with status: completed'
      );
    });

    it('should not cancel already failed task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Failing Task',
        command: 'exit 1',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      await expect(taskManager.cancelTask(task.id)).rejects.toThrow(
        'Cannot cancel task with status: failed'
      );
    });

    it('should not cancel already cancelled task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Task',
        command: 'echo hello',
      });

      await taskManager.cancelTask(task.id);

      await expect(taskManager.cancelTask(task.id)).rejects.toThrow(
        'Cannot cancel task with status: cancelled'
      );
    });
  });

  describe('Kill Running Task', () => {
    it('should stop task with SIGTERM', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Killable Task',
        command: 'sleep 10',
      });

      await taskManager.startTask(task.id);

      const killed = await taskManager.stopTask(task.id, 'SIGTERM');

      expect(killed.status).toBe('killed');
      expect(killed.error).toContain('SIGTERM');
      expect(killed.completedAt).toBeInstanceOf(Date);
    });

    it('should stop task with SIGKILL', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Force Kill Task',
        command: 'sleep 10',
      });

      await taskManager.startTask(task.id);

      const killed = await taskManager.stopTask(task.id, 'SIGKILL');

      expect(killed.status).toBe('killed');
      expect(killed.error).toContain('SIGKILL');
    });

    it('should stop pending task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Pending Task',
        command: 'echo hello',
      });

      const killed = await taskManager.stopTask(task.id);

      expect(killed.status).toBe('killed');
    });

    it('should not stop already completed task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Completed Task',
        command: 'echo done',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      await expect(taskManager.stopTask(task.id)).rejects.toThrow(
        'Cannot stop task with status: completed'
      );
    });

    it('should recursively stop child tasks', async () => {
      const parent = taskManager.createTask({
        type: 'local_bash',
        name: 'Parent Task',
        command: 'sleep 10',
      });

      const child = taskManager.createTask({
        type: 'local_bash',
        name: 'Child Task',
        command: 'sleep 10',
        parentTaskId: parent.id,
      });

      await taskManager.startTask(parent.id);
      await taskManager.startTask(child.id);

      await taskManager.stopTask(parent.id, 'SIGTERM');

      const childTask = taskManager.getTask(child.id);
      expect(childTask?.status).toBe('killed');
    });
  });

  describe('Parent-Child Task Relationships', () => {
    it('should track parent-child relationship', () => {
      const parent = taskManager.createTask({
        type: 'local_bash',
        name: 'Parent',
      });

      const child = taskManager.createTask({
        type: 'local_bash',
        name: 'Child',
        parentTaskId: parent.id,
      });

      expect(child.parentTaskId).toBe(parent.id);
      expect(parent.childTaskIds).toContain(child.id);
    });

    it('should handle multiple children', () => {
      const parent = taskManager.createTask({
        type: 'local_bash',
        name: 'Parent',
      });

      const child1 = taskManager.createTask({
        type: 'local_bash',
        name: 'Child 1',
        parentTaskId: parent.id,
      });

      const child2 = taskManager.createTask({
        type: 'local_bash',
        name: 'Child 2',
        parentTaskId: parent.id,
      });

      expect(parent.childTaskIds).toHaveLength(2);
      expect(parent.childTaskIds).toContain(child1.id);
      expect(parent.childTaskIds).toContain(child2.id);
    });

    it('should handle nested parent-child', () => {
      const grandparent = taskManager.createTask({
        type: 'local_bash',
        name: 'Grandparent',
      });

      const parent = taskManager.createTask({
        type: 'local_bash',
        name: 'Parent',
        parentTaskId: grandparent.id,
      });

      const child = taskManager.createTask({
        type: 'local_bash',
        name: 'Child',
        parentTaskId: parent.id,
      });

      expect(parent.parentTaskId).toBe(grandparent.id);
      expect(child.parentTaskId).toBe(parent.id);
      expect(grandparent.childTaskIds).toContain(parent.id);
      expect(parent.childTaskIds).toContain(child.id);
    });

    it('should not fail when parent does not exist', () => {
      const orphan = taskManager.createTask({
        type: 'local_bash',
        name: 'Orphan',
        parentTaskId: 'non-existent-parent',
      });

      expect(orphan.parentTaskId).toBe('non-existent-parent');
      expect(orphan.childTaskIds).toEqual([]);
    });
  });

  describe('Task Eviction', () => {
    it('should evict old completed tasks', async () => {
      const manager = new TaskManager({
        maxCompletedTasks: 3,
        enableEviction: true,
      });

      // Create and complete 5 tasks
      for (let i = 0; i < 5; i++) {
        const task = manager.createTask({
          type: 'dream',
          name: `Task ${i}`,
        });
        await manager.startTask(task.id);
        await new Promise(resolve => setTimeout(resolve, 10));
      }

      const evicted = manager.evictOldTasks();

      expect(evicted).toBe(2); // 5 completed - 3 max = 2 evicted
      expect(manager.getAllTasks()).toHaveLength(3);

      await manager.cleanup();
    });

    it('should not evict tasks with running children', async () => {
      const manager = new TaskManager({
        maxCompletedTasks: 1,
        enableEviction: true,
      });

      const parent = manager.createTask({
        type: 'local_bash',
        name: 'Parent',
        command: 'echo done',
      });

      const child = manager.createTask({
        type: 'local_bash',
        name: 'Child',
        command: 'sleep 10',
        parentTaskId: parent.id,
      });

      await manager.startTask(parent.id);
      await manager.startTask(child.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      // Parent completed, child running
      const evicted = manager.evictOldTasks();

      expect(evicted).toBe(0);
      expect(manager.getTask(parent.id)).toBeDefined();

      await manager.cleanup();
    });

    it('should respect custom max completed tasks', async () => {
      const manager = new TaskManager({
        maxCompletedTasks: 5,
        enableEviction: true,
      });

      for (let i = 0; i < 10; i++) {
        const task = manager.createTask({
          type: 'dream',
          name: `Task ${i}`,
        });
        await manager.startTask(task.id);
        await new Promise(resolve => setTimeout(resolve, 10));
      }

      const evicted = manager.evictOldTasks();

      expect(evicted).toBe(5); // 10 completed - 5 max = 5 evicted

      await manager.cleanup();
    });
  });
});
