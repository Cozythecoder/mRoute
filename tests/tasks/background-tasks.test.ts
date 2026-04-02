/**
 * Background Tasks Tests
 * Tests for background task detection and management
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  TaskManager,
  type Task,
} from '@mroute/core';

describe('Background Tasks', () => {
  let taskManager: TaskManager;

  beforeEach(() => {
    taskManager = new TaskManager();
  });

  afterEach(async () => {
    await taskManager.cleanup();
  });

  describe('Background task detection', () => {
    it('should create background task with isBackground flag', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Background Task',
        command: 'echo hello',
        isBackground: true,
      });

      expect(task.isBackground).toBe(true);
    });

    it('should create foreground task by default', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Foreground Task',
        command: 'echo hello',
      });

      expect(task.isBackground).toBe(false);
    });

    it('should explicitly set foreground task', () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Foreground Task',
        command: 'echo hello',
        isBackground: false,
      });

      expect(task.isBackground).toBe(false);
    });
  });

  describe('getBackgroundTasks', () => {
    it('should return all background tasks', () => {
      taskManager.createTask({
        type: 'local_bash',
        name: 'BG 1',
        isBackground: true,
      });

      taskManager.createTask({
        type: 'local_bash',
        name: 'BG 2',
        isBackground: true,
      });

      taskManager.createTask({
        type: 'local_bash',
        name: 'FG 1',
        isBackground: false,
      });

      const background = taskManager.getBackgroundTasks();

      expect(background).toHaveLength(2);
      expect(background.every(t => t.isBackground)).toBe(true);
    });

    it('should return empty array when no background tasks', () => {
      taskManager.createTask({
        type: 'local_bash',
        name: 'FG 1',
        isBackground: false,
      });

      const background = taskManager.getBackgroundTasks();

      expect(background).toEqual([]);
    });

    it('should include background tasks of all types', () => {
      taskManager.createTask({ type: 'local_bash', name: 'Bash BG', isBackground: true });
      taskManager.createTask({ type: 'local_agent', name: 'Agent BG', isBackground: true });
      taskManager.createTask({ type: 'dream', name: 'Dream BG', isBackground: true });
      taskManager.createTask({ type: 'local_workflow', name: 'Workflow BG', isBackground: true });
      taskManager.createTask({ type: 'monitor_mcp', name: 'MCP BG', isBackground: true });

      const background = taskManager.getBackgroundTasks();

      expect(background).toHaveLength(5);
    });
  });

  describe('getTasks filter by background', () => {
    it('should filter by isBackground: true', () => {
      taskManager.createTask({ type: 'local_bash', name: 'BG', isBackground: true });
      taskManager.createTask({ type: 'local_bash', name: 'FG', isBackground: false });

      const background = taskManager.getTasks({ isBackground: true });

      expect(background).toHaveLength(1);
      expect(background[0].name).toBe('BG');
    });

    it('should filter by isBackground: false', () => {
      taskManager.createTask({ type: 'local_bash', name: 'BG', isBackground: true });
      taskManager.createTask({ type: 'local_bash', name: 'FG', isBackground: false });

      const foreground = taskManager.getTasks({ isBackground: false });

      expect(foreground).toHaveLength(1);
      expect(foreground[0].name).toBe('FG');
    });

    it('should combine background filter with status filter', () => {
      taskManager.createTask({
        type: 'local_bash',
        name: 'Pending BG',
        isBackground: true,
      });

      const pendingBg = taskManager.getTasks({
        isBackground: true,
        status: 'pending',
      });

      expect(pendingBg).toHaveLength(1);
    });
  });

  describe('Background task statistics', () => {
    it('should count background tasks in stats', () => {
      taskManager.createTask({ type: 'local_bash', name: 'BG 1', isBackground: true });
      taskManager.createTask({ type: 'local_bash', name: 'BG 2', isBackground: true });
      taskManager.createTask({ type: 'local_bash', name: 'FG 1', isBackground: false });

      const stats = taskManager.getStats();

      expect(stats.background).toBe(2);
      expect(stats.total).toBe(3);
    });

    it('should track running background tasks', async () => {
      const bgTask = taskManager.createTask({
        type: 'local_bash',
        name: 'Running BG',
        command: 'sleep 5',
        isBackground: true,
      });

      const fgTask = taskManager.createTask({
        type: 'local_bash',
        name: 'Running FG',
        command: 'sleep 5',
        isBackground: false,
      });

      await taskManager.startTask(bgTask.id);
      await taskManager.startTask(fgTask.id);

      const stats = taskManager.getStats();

      expect(stats.running).toBe(2);
      expect(stats.background).toBe(1);
    });
  });

  describe('Background task lifecycle', () => {
    it('should complete background task without blocking', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Background Completion',
        command: 'echo "completed"',
        isBackground: true,
      });

      await taskManager.startTask(task.id);

      // Don't wait - task runs in background
      expect(taskManager.getTask(task.id)?.status).toBe('running');

      // Wait for completion
      await new Promise(resolve => setTimeout(resolve, 200));

      expect(taskManager.getTask(task.id)?.status).toBe('completed');
    });

    it('should handle background task failure', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Background Failure',
        command: 'exit 1',
        isBackground: true,
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(taskManager.getTask(task.id)?.status).toBe('failed');
    });

    it('should allow cancelling background task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Cancellable BG',
        command: 'sleep 10',
        isBackground: true,
      });

      await taskManager.startTask(task.id);
      await taskManager.cancelTask(task.id);

      expect(taskManager.getTask(task.id)?.status).toBe('cancelled');
    });

    it('should allow stopping background task', async () => {
      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Stoppable BG',
        command: 'sleep 10',
        isBackground: true,
      });

      await taskManager.startTask(task.id);
      await taskManager.stopTask(task.id);

      expect(taskManager.getTask(task.id)?.status).toBe('killed');
    });
  });

  describe('Background task events', () => {
    it('should emit events for background tasks', async () => {
      const events: string[] = [];

      taskManager.on('task:event', (event) => {
        events.push(event.type);
      });

      const task = taskManager.createTask({
        type: 'dream',
        name: 'BG Event Task',
        isBackground: true,
      });

      await taskManager.startTask(task.id);

      expect(events).toContain('created');
      expect(events).toContain('started');
    });

    it('should emit completion event for background task', async () => {
      const events: string[] = [];

      taskManager.on('task:event', (event) => {
        if (event.type === 'completed') {
          events.push('completed');
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'BG Complete Task',
        command: 'echo done',
        isBackground: true,
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 200));

      expect(events).toContain('completed');
    });
  });

  describe('Background task with parent', () => {
    it('should allow parent-child with background flag', () => {
      const parent = taskManager.createTask({
        type: 'local_workflow',
        name: 'Parent Workflow',
        isBackground: true,
      });

      const child = taskManager.createTask({
        type: 'local_bash',
        name: 'Child Bash',
        parentTaskId: parent.id,
        isBackground: true,
      });

      expect(parent.isBackground).toBe(true);
      expect(child.isBackground).toBe(true);
      expect(child.parentTaskId).toBe(parent.id);
    });

    it('should allow mixed background/foreground parent-child', () => {
      const parent = taskManager.createTask({
        type: 'local_workflow',
        name: 'Parent Workflow',
        isBackground: false,
      });

      const child = taskManager.createTask({
        type: 'local_bash',
        name: 'Child Bash',
        parentTaskId: parent.id,
        isBackground: true,
      });

      expect(parent.isBackground).toBe(false);
      expect(child.isBackground).toBe(true);
    });
  });

  describe('Long-running background tasks', () => {
    it('should handle MCP monitor as background task', () => {
      const task = taskManager.createTask({
        type: 'monitor_mcp',
        name: 'MCP Monitor',
        isBackground: true,
      });

      expect(task.type).toBe('monitor_mcp');
      expect(task.isBackground).toBe(true);
      expect(task.status).toBe('pending');
    });

    it('should start MCP monitor task', async () => {
      const task = taskManager.createTask({
        type: 'monitor_mcp',
        name: 'MCP Monitor',
        isBackground: true,
      });

      await taskManager.startTask(task.id);

      const running = taskManager.getTask(task.id);
      expect(running?.status).toBe('running');
      expect(running?.progress.message).toBe('Monitoring MCP...');
    });

    it('should stop MCP monitor on cancel', async () => {
      const task = taskManager.createTask({
        type: 'monitor_mcp',
        name: 'MCP Monitor',
        isBackground: true,
      });

      await taskManager.startTask(task.id);
      await taskManager.cancelTask(task.id);

      expect(taskManager.getTask(task.id)?.status).toBe('cancelled');
    });
  });
});
