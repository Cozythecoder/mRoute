/**
 * Task Event System Tests
 * Tests for task event emission and listening
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  TaskManager,
  type Task,
  type TaskEvent,
} from '@mroute/core';

describe('Task Event System', () => {
  let taskManager: TaskManager;

  beforeEach(() => {
    taskManager = new TaskManager();
  });

  afterEach(async () => {
    await taskManager.cleanup();
  });

  describe('Event Types', () => {
    it('should emit created event', async () => {
      const listener = vi.fn();
      taskManager.on('task:event', (event: TaskEvent, task: Task) => {
        if (event.type === 'created') {
          listener(event, task);
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Event Test Task',
      });

      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0][0].type).toBe('created');
      expect(listener.mock.calls[0][0].taskId).toBe(task.id);
      expect(listener.mock.calls[0][1].id).toBe(task.id);
    });

    it('should emit started event', async () => {
      const listener = vi.fn();
      taskManager.on('task:event', (event: TaskEvent) => {
        if (event.type === 'started') {
          listener(event);
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Started Event Task',
        command: 'echo hello',
      });

      await taskManager.startTask(task.id);

      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0][0].type).toBe('started');
    });

    it('should emit progress event', async () => {
      const listener = vi.fn();
      taskManager.on('task:event', (event: TaskEvent) => {
        if (event.type === 'progress') {
          listener(event);
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Progress Event Task',
      });

      taskManager.updateProgress(task.id, { current: 50, message: 'Halfway' });

      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0][0].type).toBe('progress');
    });

    it('should emit output event', async () => {
      const listener = vi.fn();
      taskManager.on('task:event', (event: TaskEvent) => {
        if (event.type === 'output') {
          listener(event);
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Output Event Task',
      });

      taskManager.appendOutput(task.id, { stdout: 'Hello' });

      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0][0].type).toBe('output');
    });

    it('should emit completed event', async () => {
      const listener = vi.fn();
      taskManager.on('task:event', (event: TaskEvent) => {
        if (event.type === 'completed') {
          listener(event);
        }
      });

      const task = taskManager.createTask({
        type: 'dream',
        name: 'Completed Event Task',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0][0].type).toBe('completed');
    });

    it('should emit failed event', async () => {
      const listener = vi.fn();
      taskManager.on('task:event', (event: TaskEvent) => {
        if (event.type === 'failed') {
          listener(event);
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Failed Event Task',
        command: 'exit 1',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0][0].type).toBe('failed');
    });

    it('should emit killed event', async () => {
      const listener = vi.fn();
      taskManager.on('task:event', (event: TaskEvent) => {
        if (event.type === 'killed') {
          listener(event);
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Killed Event Task',
        command: 'sleep 10',
      });

      await taskManager.startTask(task.id);
      await taskManager.stopTask(task.id);

      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0][0].type).toBe('killed');
    });

    it('should emit cancelled event', async () => {
      const listener = vi.fn();
      taskManager.on('task:event', (event: TaskEvent) => {
        if (event.type === 'cancelled') {
          listener(event);
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Cancelled Event Task',
        command: 'sleep 10',
      });

      await taskManager.startTask(task.id);
      await taskManager.cancelTask(task.id);

      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0][0].type).toBe('cancelled');
    });

    it('should emit stalled event', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });

      const listener = vi.fn();
      taskManager.on('task:event', (event: TaskEvent) => {
        if (event.type === 'stalled') {
          listener(event);
        }
      });

      const task = taskManager.createTask({
        type: 'local_agent',
        name: 'Stalled Event Task',
        stallThresholdMs: 1000,
      });

      await taskManager.startTask(task.id);

      vi.advanceTimersByTime(6000);
      await new Promise(resolve => setImmediate(resolve));

      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0][0].type).toBe('stalled');

      vi.useRealTimers();
    });
  });

  describe('onTaskEvent listener', () => {
    it('should register task event listener', () => {
      const listener = vi.fn();
      const unsubscribe = taskManager.onTaskEvent(listener);

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Listener Test',
      });

      expect(listener).toHaveBeenCalled();
      expect(listener.mock.calls[0][0].taskId).toBe(task.id);
      expect(listener.mock.calls[0][0].type).toBe('created');
      expect(listener.mock.calls[0][1].id).toBe(task.id);

      unsubscribe();
    });

    it('should return unsubscribe function', () => {
      const listener = vi.fn();
      const unsubscribe = taskManager.onTaskEvent(listener);

      expect(unsubscribe).toBeTypeOf('function');

      unsubscribe();
    });

    it('should stop receiving events after unsubscribe', () => {
      const listener = vi.fn();
      const unsubscribe = taskManager.onTaskEvent(listener);

      // First event
      taskManager.createTask({ type: 'local_bash', name: 'Task 1' });

      unsubscribe();

      // Second event after unsubscribe
      taskManager.createTask({ type: 'local_bash', name: 'Task 2' });

      // Should only receive first event
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('should support multiple listeners', async () => {
      const listener1 = vi.fn();
      const listener2 = vi.fn();
      const listener3 = vi.fn();

      taskManager.onTaskEvent(listener1);
      taskManager.onTaskEvent(listener2);
      taskManager.onTaskEvent(listener3);

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Multiple Listeners',
      });

      expect(listener1).toHaveBeenCalled();
      expect(listener2).toHaveBeenCalled();
      expect(listener3).toHaveBeenCalled();
    });

    it('should handle listener errors gracefully', async () => {
      const errorListener = vi.fn().mockImplementation(() => {
        throw new Error('Listener error');
      });
      const goodListener = vi.fn();

      taskManager.onTaskEvent(errorListener);
      taskManager.onTaskEvent(goodListener);

      // Should not throw even though errorListener throws
      expect(() => {
        taskManager.createTask({ type: 'local_bash', name: 'Error Test' });
      }).not.toThrow();

      // Good listener should still be called
      expect(goodListener).toHaveBeenCalled();
    });
  });

  describe('Event Data', () => {
    it('should include timestamp in event', () => {
      const before = new Date();

      const listener = vi.fn();
      taskManager.onTaskEvent(listener);

      taskManager.createTask({ type: 'local_bash', name: 'Timestamp Test' });

      const after = new Date();

      const event = listener.mock.calls[0][0];
      expect(event.timestamp).toBeInstanceOf(Date);
      expect(event.timestamp.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(event.timestamp.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('should include output data in output event', async () => {
      const listener = vi.fn();
      taskManager.onTaskEvent((event) => {
        if (event.type === 'output') {
          listener(event);
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Output Data Test',
      });

      taskManager.appendOutput(task.id, { stdout: 'Hello', stderr: 'Warning' });

      expect(listener).toHaveBeenCalled();
      expect(listener.mock.calls[0][0].data).toBeDefined();
    });

    it('should include progress data in progress event', () => {
      const listener = vi.fn();
      taskManager.onTaskEvent((event) => {
        if (event.type === 'progress') {
          listener(event);
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Progress Data Test',
      });

      taskManager.updateProgress(task.id, { current: 75, message: 'Almost done' });

      expect(listener).toHaveBeenCalled();
      expect(listener.mock.calls[0][0].data).toBeDefined();
    });
  });

  describe('Event Sequence', () => {
    it('should emit events in correct order', async () => {
      const events: string[] = [];

      taskManager.onTaskEvent((event) => {
        events.push(event.type);
      });

      const task = taskManager.createTask({
        type: 'dream',
        name: 'Sequence Test',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(events).toEqual(['created', 'started', 'progress', 'completed']);
    });

    it('should emit created before started', async () => {
      const order: string[] = [];

      taskManager.onTaskEvent((event) => {
        order.push(event.type);
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Order Test',
        command: 'echo hello',
      });

      await taskManager.startTask(task.id);

      const createdIndex = order.indexOf('created');
      const startedIndex = order.indexOf('started');

      expect(createdIndex).toBeLessThan(startedIndex);
    });

    it('should emit output events during execution', async () => {
      const outputEvents: TaskEvent[] = [];

      taskManager.onTaskEvent((event) => {
        if (event.type === 'output') {
          outputEvents.push(event);
        }
      });

      const task = taskManager.createTask({
        type: 'local_bash',
        name: 'Output Stream Test',
        command: 'echo "line1" && echo "line2"',
      });

      await taskManager.startTask(task.id);
      await new Promise(resolve => setTimeout(resolve, 200));

      // Should receive output events
      expect(outputEvents.length).toBeGreaterThan(0);
    });
  });
});
