/**
 * Stall Detection Tests
 * Tests for the 45s stall threshold
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  TaskManager,
  type Task,
} from '@mroute/core';

describe('Stall Detection', () => {
  let taskManager: TaskManager;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    taskManager = new TaskManager({
      maxCompletedTasks: 100,
      defaultStallThresholdMs: 45000,
    });
  });

  afterEach(async () => {
    await taskManager.cleanup();
    vi.useRealTimers();
  });

  describe('45s threshold', () => {
    it('should detect stalled task after 45 seconds of inactivity', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Stall Test Task',
        command: 'sleep 10',
        stallThresholdMs: 45000,
      });

      await taskManager.startTask(task.id);

      // Move forward 46 seconds
      vi.advanceTimersByTime(46000);
      await new Promise(resolve => setImmediate(resolve));

      const stats = taskManager.getStats();
      expect(stats.stalled).toBe(1);
    });

    it('should not flag task as stalled before threshold', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Active Task',
        command: 'sleep 10',
        stallThresholdMs: 45000,
      });

      await taskManager.startTask(task.id);

      // Move forward 30 seconds
      vi.advanceTimersByTime(30000);
      await new Promise(resolve => setImmediate(resolve));

      const stats = taskManager.getStats();
      expect(stats.stalled).toBe(0);
    });

    it('should reset stall timer on activity', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Active Task',
        command: 'sleep 10',
        stallThresholdMs: 45000,
      });

      await taskManager.startTask(task.id);

      // Move forward 40 seconds
      vi.advanceTimersByTime(40000);
      await new Promise(resolve => setImmediate(resolve));

      // Trigger activity
      taskManager.updateProgress(task.id, { current: 50 });

      // Move forward another 40 seconds (total 80s, but only 40s since last activity)
      vi.advanceTimersByTime(40000);
      await new Promise(resolve => setImmediate(resolve));

      const stats = taskManager.getStats();
      expect(stats.stalled).toBe(0);
    });

    it('should use custom stall threshold', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Custom Threshold Task',
        command: 'sleep 10',
        stallThresholdMs: 10000, // 10 seconds
      });

      await taskManager.startTask(task.id);

      // Move forward 11 seconds
      vi.advanceTimersByTime(11000);
      await new Promise(resolve => setImmediate(resolve));

      const stats = taskManager.getStats();
      expect(stats.stalled).toBe(1);
    });
  });

  describe('Auto-kill stalled bash tasks', () => {
    it('should auto-kill stalled local_bash tasks', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Auto-kill Task',
        command: 'sleep 10',
        stallThresholdMs: 1000,
      });

      await taskManager.startTask(task.id);

      // Wait for stall detection and auto-kill
      vi.advanceTimersByTime(6000);
      await new Promise(resolve => setImmediate(resolve));

      const killed = taskManager.getTask(task.id);
      expect(killed?.status).toBe('killed');
    });

    it('should not auto-kill non-bash tasks', async () => {
      const task = taskManager.createTask({
        type: 'local_agent',
        name: 'Non-bash Task',
        stallThresholdMs: 1000,
      });

      await taskManager.startTask(task.id);

      // Wait beyond stall threshold
      vi.advanceTimersByTime(6000);
      await new Promise(resolve => setImmediate(resolve));

      const stillRunning = taskManager.getTask(task.id);
      expect(stillRunning?.status).toBe('running');
    });

    it('should only auto-kill local_bash type', async () => {
      const types = [
        { type: 'local_bash' as const, shouldKill: true },
        { type: 'local_agent' as const, shouldKill: false },
        { type: 'remote_agent' as const, shouldKill: false },
        { type: 'local_workflow' as const, shouldKill: false },
        { type: 'monitor_mcp' as const, shouldKill: false },
        { type: 'dream' as const, shouldKill: false },
      ];

      for (const { type, shouldKill } of types) {
        const manager = new TaskManager({
          maxCompletedTasks: 100,
          defaultStallThresholdMs: 1000,
        });

        const task = manager.createTask({
          type,
          name: `${type} Task`,
          stallThresholdMs: 1000,
        });

        await manager.startTask(task.id);

        vi.advanceTimersByTime(6000);
        await new Promise(resolve => setImmediate(resolve));

        const t = manager.getTask(task.id);

        if (shouldKill) {
          expect(t?.status).toBe('killed');
        } else {
          expect(t?.status).toBe('running');
        }

        await manager.cleanup();
      }
    });
  });

  describe('Stall event emission', () => {
    it('should emit stalled event', async () => {
      const stalledListener = vi.fn();
      taskManager.on('task:event', (event, task) => {
        if (event.type === 'stalled') {
          stalledListener(event, task);
        }
      });

      const task = taskManager.createTask({
        type: 'local_agent',
        name: 'Event Test Task',
        stallThresholdMs: 1000,
      });

      await taskManager.startTask(task.id);

      vi.advanceTimersByTime(6000);
      await new Promise(resolve => setImmediate(resolve));

      expect(stalledListener).toHaveBeenCalled();
      expect(stalledListener.mock.calls[0][0].type).toBe('stalled');
      expect(stalledListener.mock.calls[0][1].id).toBe(task.id);
    });

    it('should emit stalled event for each stalled task', async () => {
      const stalledListener = vi.fn();
      taskManager.on('task:event', (event) => {
        if (event.type === 'stalled') {
          stalledListener(event);
        }
      });

      const task1 = taskManager.createTask({
        type: 'local_agent',
        name: 'Task 1',
        stallThresholdMs: 1000,
      });

      const task2 = taskManager.createTask({
        type: 'local_agent',
        name: 'Task 2',
        stallThresholdMs: 1000,
      });

      await taskManager.startTask(task1.id);
      await taskManager.startTask(task2.id);

      vi.advanceTimersByTime(6000);
      await new Promise(resolve => setImmediate(resolve));

      expect(stalledListener).toHaveBeenCalledTimes(2);
    });
  });

  describe('Progress tracking updates activity', () => {
    it('should update lastActivityAt on progress update', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Progress Activity Task',
        command: 'sleep 10',
      });

      await taskManager.startTask(task.id);

      const beforeUpdate = new Date();
      await new Promise(resolve => setTimeout(resolve, 10));

      taskManager.updateProgress(task.id, { current: 25 });

      const afterTask = taskManager.getTask(task.id);
      expect(afterTask?.lastActivityAt.getTime()).toBeGreaterThan(beforeUpdate.getTime());
    });

    it('should update lastActivityAt on output append', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Output Activity Task',
        command: 'sleep 10',
      });

      await taskManager.startTask(task.id);

      const beforeUpdate = new Date();
      await new Promise(resolve => setTimeout(resolve, 10));

      taskManager.appendOutput(task.id, { stdout: 'output' });

      const afterTask = taskManager.getTask(task.id);
      expect(afterTask?.lastActivityAt.getTime()).toBeGreaterThan(beforeUpdate.getTime());
    });

    it('should prevent stall when progress updates regularly', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Keepalive Task',
        command: 'sleep 10',
        stallThresholdMs: 2000,
      });

      await taskManager.startTask(task.id);

      // Simulate progress updates every second for 10 seconds
      for (let i = 0; i < 10; i++) {
        vi.advanceTimersByTime(1000);
        taskManager.updateProgress(task.id, { current: i * 10 });
        await new Promise(resolve => setImmediate(resolve));
      }

      const stats = taskManager.getStats();
      expect(stats.stalled).toBe(0);
    });
  });

  describe('Stall detection interval', () => {
    it('should check for stalls every 5 seconds', () => {
      const setIntervalSpy = vi.spyOn(global, 'setInterval');

      const manager = new TaskManager();

      expect(setIntervalSpy).toHaveBeenCalledWith(
        expect.any(Function),
        5000
      );

      manager.cleanup();
      setIntervalSpy.mockRestore();
    });
  });

  describe('Completed tasks are not stalled', () => {
    it('should not flag completed tasks as stalled', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Quick Task',
        command: 'echo done',
        stallThresholdMs: 1000,
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      // Task completed immediately
      expect(taskManager.getTask(task.id)?.status).toBe('completed');

      vi.advanceTimersByTime(10000);
      await new Promise(resolve => setImmediate(resolve));

      const stats = taskManager.getStats();
      expect(stats.stalled).toBe(0);
    });

    it('should not flag failed tasks as stalled', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Failing Task',
        command: 'exit 1',
        stallThresholdMs: 1000,
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(taskManager.getTask(task.id)?.status).toBe('failed');

      vi.advanceTimersByTime(10000);
      await new Promise(resolve => setImmediate(resolve));

      const stats = taskManager.getStats();
      expect(stats.stalled).toBe(0);
    });

    it('should not flag killed tasks as stalled', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Killed Task',
        command: 'sleep 10',
        stallThresholdMs: 1000,
      });

      await taskManager.startTask(task.id);
      await taskManager.stopTask(task.id);

      vi.advanceTimersByTime(10000);
      await new Promise(resolve => setImmediate(resolve));

      const stats = taskManager.getStats();
      expect(stats.stalled).toBe(0);
    });

    it('should not flag cancelled tasks as stalled', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Cancelled Task',
        command: 'sleep 10',
        stallThresholdMs: 1000,
      });

      await taskManager.startTask(task.id);
      await taskManager.cancelTask(task.id);

      vi.advanceTimersByTime(10000);
      await new Promise(resolve => setImmediate(resolve));

      const stats = taskManager.getStats();
      expect(stats.stalled).toBe(0);
    });
  });
});
