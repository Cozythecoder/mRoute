/**
 * Workflow Engine Tests
 * Tests for the real workflow execution engine
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WorkflowEngine, WorkflowStorage } from '../server/utils/workflow-engine';
import { sampleWorkflows } from '../server/utils/workflow-samples';
import { mkdir, rm } from 'node:fs/promises';
import { join, tmpdir } from 'node:path';
import { randomUUID } from 'node:crypto';

describe('WorkflowEngine', () => {
  let engine: WorkflowEngine;
  let tempDir: string;

  beforeEach(async () => {
    tempDir = join(tmpdir(), 'workflow-test', randomUUID());
    await mkdir(tempDir, { recursive: true });

    const storage = new WorkflowStorage(tempDir);
    engine = new WorkflowEngine(storage);
    await engine.initialize();
  });

  afterEach(async () => {
    await engine.dispose();
    await rm(tempDir, { recursive: true, force: true });
  });

  describe('Workflow Management', () => {
    it('should create a workflow', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Test Workflow',
        description: 'A test workflow',
        version: '1.0.0',
        variables: [],
        steps: [{
          id: 'step-1',
          name: 'Test Step',
          type: 'wait',
          wait: { durationMs: 100 },
        }],
      });

      expect(workflow.id).toBeDefined();
      expect(workflow.name).toBe('Test Workflow');
      expect(workflow.steps).toHaveLength(1);
    });

    it('should get a workflow by id', async () => {
      const created = await engine.createWorkflow({
        name: 'Get Test',
        steps: [{
          id: 'step-1',
          name: 'Test Step',
          type: 'wait',
          wait: { durationMs: 100 },
        }],
      });

      const retrieved = await engine.getWorkflow(created.id);
      expect(retrieved).not.toBeNull();
      expect(retrieved?.name).toBe('Get Test');
    });

    it('should list all workflows', async () => {
      await engine.createWorkflow({
        name: 'Workflow 1',
        steps: [{ id: 's1', name: 'Step 1', type: 'wait', wait: { durationMs: 100 } }],
      });

      await engine.createWorkflow({
        name: 'Workflow 2',
        steps: [{ id: 's1', name: 'Step 1', type: 'wait', wait: { durationMs: 100 } }],
      });

      const workflows = await engine.listWorkflows();
      expect(workflows.length).toBeGreaterThanOrEqual(2);
    });

    it('should delete a workflow', async () => {
      const created = await engine.createWorkflow({
        name: 'Delete Test',
        steps: [{ id: 's1', name: 'Step 1', type: 'wait', wait: { durationMs: 100 } }],
      });

      const deleted = await engine.deleteWorkflow(created.id);
      expect(deleted).toBe(true);

      const retrieved = await engine.getWorkflow(created.id);
      expect(retrieved).toBeNull();
    });
  });

  describe('Workflow Execution', () => {
    it('should start an execution', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Execution Test',
        steps: [{ id: 's1', name: 'Step 1', type: 'wait', wait: { durationMs: 100 } }],
      });

      const execution = await engine.startExecution(workflow.id);

      expect(execution.executionId).toBeDefined();
      expect(execution.workflowId).toBe(workflow.id);
      expect(execution.status).toBe('running');
    });

    it('should track execution status', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Status Test',
        steps: [{ id: 's1', name: 'Step 1', type: 'wait', wait: { durationMs: 100 } }],
      });

      const execution = await engine.startExecution(workflow.id);

      // Wait for completion
      await new Promise(resolve => setTimeout(resolve, 500));

      const updated = await engine.getExecution(execution.executionId);
      expect(updated?.status).toBe('completed');
      expect(updated?.progress).toBe(100);
    });

    it('should stop a running execution', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Stop Test',
        steps: [
          { id: 's1', name: 'Step 1', type: 'wait', wait: { durationMs: 5000 } },
          { id: 's2', name: 'Step 2', type: 'wait', wait: { durationMs: 5000 } },
        ],
      });

      const execution = await engine.startExecution(workflow.id);

      // Stop immediately
      const stopped = await engine.stopExecution(execution.executionId);
      expect(stopped).toBe(true);

      const updated = await engine.getExecution(execution.executionId);
      expect(updated?.status).toBe('stopped');
    });

    it('should handle variables', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Variable Test',
        variables: [
          { name: 'message', type: 'string', required: true },
          { name: 'count', type: 'number', default: 5 },
        ],
        steps: [{
          id: 's1',
          name: 'Variable Step',
          type: 'wait',
          wait: { durationMs: 100 },
          outputs: { 'result': 'outputVar' },
        }],
      });

      const execution = await engine.startExecution(workflow.id, {
        message: 'Hello World',
        count: 10,
      });

      expect(execution.variables.message).toBe('Hello World');
      expect(execution.variables.count).toBe(10);
    });
  });

  describe('Step Types', () => {
    it('should execute wait steps', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Wait Test',
        steps: [{ id: 's1', name: 'Wait Step', type: 'wait', wait: { durationMs: 100 } }],
      });

      const startTime = Date.now();
      const execution = await engine.startExecution(workflow.id);

      await new Promise(resolve => setTimeout(resolve, 300));

      const endTime = Date.now();
      expect(endTime - startTime).toBeGreaterThanOrEqual(100);
      expect(execution.status).toBe('completed');
    });

    it('should execute condition steps', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Condition Test',
        variables: [{ name: 'shouldRun', type: 'boolean', default: true }],
        steps: [
          { id: 's1', name: 'Condition', type: 'condition', conditionConfig: { expression: '{{shouldRun}} === true' } },
          { id: 's2', name: 'Conditional Step', type: 'wait', wait: { durationMs: 100 }, condition: '{{shouldRun}} === true' },
        ],
      });

      const execution = await engine.startExecution(workflow.id, { shouldRun: false });
      await new Promise(resolve => setTimeout(resolve, 300));

      const updated = await engine.getExecution(execution.executionId);
      expect(updated?.status).toBe('completed');
    });

    it('should execute loop steps', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Loop Test',
        variables: [{ name: 'items', type: 'array', default: [1, 2, 3] }],
        steps: [{
          id: 'loop1',
          name: 'Loop Step',
          type: 'loop',
          loop: {
            items: '{{items}}',
            itemVar: 'item',
            steps: [{ id: 'inner', name: 'Inner Step', type: 'wait', wait: { durationMs: 50 } }],
          },
        }],
      });

      const execution = await engine.startExecution(workflow.id);
      await new Promise(resolve => setTimeout(resolve, 1000));

      const updated = await engine.getExecution(execution.executionId);
      expect(updated?.status).toBe('completed');
    });
  });

  describe('Log Capture', () => {
    it('should capture step logs', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Log Test',
        steps: [
          { id: 's1', name: 'Step 1', type: 'wait', wait: { durationMs: 100 } },
          { id: 's2', name: 'Step 2', type: 'wait', wait: { durationMs: 100 } },
        ],
      });

      const execution = await engine.startExecution(workflow.id);
      await new Promise(resolve => setTimeout(resolve, 500));

      const logs = await engine.getLogs(execution.executionId);
      expect(logs.length).toBeGreaterThan(0);

      const stepLogs = logs.filter(l => l.stepId === 's1');
      expect(stepLogs.length).toBeGreaterThanOrEqual(2); // Started + completed
    });
  });

  describe('Error Handling', () => {
    it('should handle step failures', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Error Test',
        steps: [
          {
            id: 's1',
            name: 'Failing Step',
            type: 'tool',
            tool: { name: 'nonexistent-tool', input: {} },
            onError: 'stop',
          },
        ],
      });

      const execution = await engine.startExecution(workflow.id);
      await new Promise(resolve => setTimeout(resolve, 500));

      const updated = await engine.getExecution(execution.executionId);
      expect(updated?.status).toBe('failed');
      expect(updated?.error).toBeDefined();
    });

    it('should support retry logic', async () => {
      const workflow = await engine.createWorkflow({
        name: 'Retry Test',
        steps: [{
          id: 's1',
          name: 'Retry Step',
          type: 'tool',
          tool: { name: 'nonexistent-tool', input: {} },
          maxRetries: 2,
          retryDelayMs: 100,
          onError: 'stop',
        }],
      });

      const execution = await engine.startExecution(workflow.id);
      await new Promise(resolve => setTimeout(resolve, 1000));

      const updated = await engine.getExecution(execution.executionId);
      expect(updated?.status).toBe('failed');
      // Should have tried 3 times (initial + 2 retries)
      const step = updated?.steps[0];
      expect(step?.retryCount).toBe(2);
    });
  });

  describe('Event Emitter', () => {
    it('should emit execution events', async () => {
      const events: string[] = [];

      engine.on('execution:created', () => events.push('created'));
      engine.on('execution:started', () => events.push('started'));
      engine.on('execution:completed', () => events.push('completed'));

      const workflow = await engine.createWorkflow({
        name: 'Event Test',
        steps: [{ id: 's1', name: 'Step 1', type: 'wait', wait: { durationMs: 100 } }],
      });

      await engine.startExecution(workflow.id);
      await new Promise(resolve => setTimeout(resolve, 500));

      expect(events).toContain('created');
      expect(events).toContain('started');
      expect(events).toContain('completed');
    });
  });
});

describe('Sample Workflows', () => {
  it('should have valid sample workflows', () => {
    expect(sampleWorkflows.length).toBeGreaterThan(0);

    for (const workflow of sampleWorkflows) {
      expect(workflow.id).toBeDefined();
      expect(workflow.name).toBeDefined();
      expect(workflow.steps).toBeInstanceOf(Array);
      expect(workflow.variables).toBeInstanceOf(Array);

      for (const step of workflow.steps) {
        expect(step.id).toBeDefined();
        expect(step.name).toBeDefined();
        expect(step.type).toBeDefined();
      }
    }
  });
});

describe('WorkflowStorage', () => {
  let storage: WorkflowStorage;
  let tempDir: string;

  beforeEach(async () => {
    tempDir = join(tmpdir(), 'workflow-storage-test', randomUUID());
    storage = new WorkflowStorage(tempDir);
    await storage.initialize();
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('should persist and retrieve workflows', async () => {
    const workflow = {
      id: 'test-1',
      name: 'Test',
      version: '1.0.0',
      variables: [],
      steps: [{ id: 's1', name: 'Step', type: 'wait' as const, wait: { durationMs: 100 } }],
    };

    await storage.saveWorkflow(workflow);
    const retrieved = await storage.loadWorkflow('test-1');

    expect(retrieved).toEqual(workflow);
  });

  it('should persist execution logs', async () => {
    const log = {
      timestamp: new Date(),
      level: 'info' as const,
      message: 'Test log',
      source: 'system' as const,
      stepId: 's1',
    };

    await storage.appendLog('exec-1', log);
    const logs = await storage.getLogs('exec-1');

    expect(logs).toHaveLength(1);
    expect(logs[0].message).toBe('Test log');
  });
});
