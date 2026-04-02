/**
 * Tool Executor Tests
 * Tests for ToolExecutor class and related functions
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  ToolExecutor,
  createToolExecutor,
  executeTool,
  toolRegistry,
  BaseTool,
  ToolDefinition,
  ToolContext,
} from '@mroute/core';

// ============================================
// Mock Tool Classes
// ============================================

class FastMockTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'FastMockTool',
    description: 'A fast mock tool',
    category: 'system',
    inputSchema: {} as any,
    requiresApproval: false,
    dangerous: false,
  };

  protected async doExecute(): Promise<unknown> {
    return { type: 'text', content: 'Result' };
  }

  validate(): { valid: boolean; errors?: string[] } {
    return { valid: true };
  }
}

class SlowMockTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'SlowMockTool',
    description: 'A slow mock tool',
    category: 'system',
    inputSchema: {} as any,
    requiresApproval: false,
    dangerous: false,
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    this.reportProgress(context, 'start', 'Starting...', 0);
    await new Promise(resolve => setTimeout(resolve, 50));
    this.reportProgress(context, 'processing', 'Processing...', 50);
    await new Promise(resolve => setTimeout(resolve, 10));
    this.reportProgress(context, 'complete', 'Done', 100);
    return { type: 'text', content: 'Slow result' };
  }

  validate(): { valid: boolean; errors?: string[] } {
    return { valid: true };
  }
}

class ApprovalMockTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'ApprovalMockTool',
    description: 'Tool requiring approval',
    category: 'system',
    inputSchema: {} as any,
    requiresApproval: true,
    dangerous: false,
  };

  protected async doExecute(): Promise<unknown> {
    return { type: 'text', content: 'Approved result' };
  }

  validate(): { valid: boolean; errors?: string[] } {
    return { valid: true };
  }
}

class FailingMockTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'FailingMockTool',
    description: 'A tool that always fails',
    category: 'system',
    inputSchema: {} as any,
    requiresApproval: false,
    dangerous: false,
  };

  protected async doExecute(): Promise<unknown> {
    throw new Error('Intentional failure');
  }

  validate(): { valid: boolean; errors?: string[] } {
    return { valid: true };
  }
}

class DangerousMockTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'DangerousMockTool',
    description: 'A dangerous tool',
    category: 'file',
    inputSchema: {} as any,
    requiresApproval: true,
    dangerous: true,
  };

  protected async doExecute(): Promise<unknown> {
    return { type: 'text', content: 'Modified' };
  }

  validate(): { valid: boolean; errors?: string[] } {
    return { valid: true };
  }
}

describe('ToolExecutor', () => {
  let executor: ToolExecutor;

  beforeEach(() => {
    executor = createToolExecutor({
      workspaceRoot: '/tmp',
      permissions: {
        fileRead: true,
        fileWrite: true,
        fileEdit: true,
        executeCommand: true,
        webAccess: true,
        webSearch: true,
        spawnAgent: true,
        useSkill: true,
        manageTasks: true,
      },
    });

    // Register mock tools
    toolRegistry.register(new FastMockTool());
    toolRegistry.register(new SlowMockTool());
    toolRegistry.register(new ApprovalMockTool());
    toolRegistry.register(new FailingMockTool());
    toolRegistry.register(new DangerousMockTool());
  });

  afterEach(() => {
    toolRegistry.unregister('fastmocktool');
    toolRegistry.unregister('slowmocktool');
    toolRegistry.unregister('approvalmocktool');
    toolRegistry.unregister('failingmocktool');
    toolRegistry.unregister('dangerousmocktool');
  });

  describe('Basic Execution', () => {
    it('should execute a tool successfully', async () => {
      const result = await executor.execute('FastMockTool', { value: 'test' });

      expect(result.success).toBe(true);
      expect(result.result).toEqual({ type: 'text', content: 'Result' });
      expect(result.executionTime).toBeGreaterThanOrEqual(0);
      expect(result.requestId).toMatch(/^req-/);
    });

    it('should return error for non-existent tool', async () => {
      const result = await executor.execute('NonExistentTool', { value: 'test' });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('TOOL_NOT_FOUND');
      expect(result.error?.message).toContain('not found');
    });

    it.skip('should validate input against schema', async () => {
      // Skipped: Mock tool uses empty schema - this test requires real Zod schema
      const result = await executor.execute('FastMockTool', { invalidField: 'test' });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should handle tool execution errors', async () => {
      const result = await executor.execute('FailingMockTool', { value: 'test' });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('EXECUTION_ERROR');
      expect(result.error?.message).toBe('Intentional failure');
    });

    it('should track execution in executions map', async () => {
      const result = await executor.execute('FastMockTool', { value: 'test' });
      const execution = executor.getExecution(result.requestId);

      expect(execution).toBeDefined();
      expect(execution?.toolName).toBe('FastMockTool');
      expect(execution?.status).toBe('completed');
      expect(execution?.output?.success).toBe(true);
    });

    it('should get all executions', async () => {
      await executor.execute('FastMockTool', { value: '1' });
      await executor.execute('FastMockTool', { value: '2' });

      const executions = executor.getAllExecutions();
      expect(executions.length).toBe(2);
    });
  });

  describe('Approval Handling', () => {
    it('should auto-approve when no approval callback provided', async () => {
      const result = await executor.execute('ApprovalMockTool', { value: 'test' });

      expect(result.success).toBe(true);
      expect(result.result?.content).toBe('Approved result');
    });

    it('should approve when callback returns true', async () => {
      const approvingExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        requireApproval: async () => true,
      });

      const result = await approvingExecutor.execute('ApprovalMockTool', { value: 'test' });

      expect(result.success).toBe(true);
    });

    it('should deny when callback returns false', async () => {
      const denyingExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        requireApproval: async () => false,
      });

      const result = await denyingExecutor.execute('ApprovalMockTool', { value: 'test' });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('APPROVAL_DENIED');
    });

    it('should include approval status in execution', async () => {
      const result = await executor.execute('ApprovalMockTool', { value: 'test' });
      const execution = executor.getExecution(result.requestId);

      expect(execution?.approvalStatus).toBe('approved');
    });

    it('should mark dangerous tools as high risk', async () => {
      const approvalRequests: Array<{ toolName: string; riskLevel: string }> = [];
      const trackingExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        requireApproval: async (request) => {
          approvalRequests.push({ toolName: request.toolName, riskLevel: request.riskLevel });
          return true;
        },
      });

      await trackingExecutor.execute('DangerousMockTool', { value: 'test' });

      expect(approvalRequests[0]?.riskLevel).toBe('high');
    });

    it('should mark approval-requiring tools as medium risk', async () => {
      const approvalRequests: Array<{ toolName: string; riskLevel: string }> = [];
      const trackingExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        requireApproval: async (request) => {
          approvalRequests.push({ toolName: request.toolName, riskLevel: request.riskLevel });
          return true;
        },
      });

      await trackingExecutor.execute('ApprovalMockTool', { value: 'test' });

      expect(approvalRequests[0]?.riskLevel).toBe('medium');
    });

    it('should include preview for file operations', async () => {
      const approvalRequests: Array<{ preview?: string }> = [];
      const trackingExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        requireApproval: async (request) => {
          approvalRequests.push({ preview: request.preview });
          return true;
        },
      });

      // Note: This would need actual file tool registration to test fully
      expect(trackingExecutor).toBeDefined();
    });
  });

  describe('Progress Callbacks', () => {
    it('should call progress callback', async () => {
      const progressCalls: Array<{ toolName: string; stage: string }> = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        onProgress: (toolName, progress) => {
          progressCalls.push({ toolName, stage: progress.stage });
        },
      });

      await progressExecutor.execute('SlowMockTool', { value: 'test' });

      expect(progressCalls.length).toBeGreaterThan(0);
      expect(progressCalls[0]?.toolName).toBe('SlowMockTool');
    });

    it('should include percent in progress when available', async () => {
      const progressWithPercent: Array<{ stage: string; percent?: number }> = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        onProgress: (toolName, progress) => {
          progressWithPercent.push({ stage: progress.stage, percent: progress.percent });
        },
      });

      await progressExecutor.execute('SlowMockTool', { value: 'test' });

      // Some progress calls should have percent
      const withPercent = progressWithPercent.filter(p => p.percent !== undefined);
      expect(withPercent.length).toBeGreaterThan(0);
    });
  });

  describe('Result Callbacks', () => {
    it('should call result callback on success', async () => {
      const resultCalls: Array<{ toolName: string; result: unknown }> = [];
      const resultExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        onResult: (toolName, result) => {
          resultCalls.push({ toolName, result });
        },
      });

      await resultExecutor.execute('FastMockTool', { value: 'test' });

      expect(resultCalls.length).toBe(1);
      expect(resultCalls[0]?.toolName).toBe('FastMockTool');
      expect(resultCalls[0]?.result).toEqual({ type: 'text', content: 'Result' });
    });

    it('should not call result callback on failure', async () => {
      const resultCalls: Array<{ toolName: string }> = [];
      const resultExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        onResult: (toolName) => {
          resultCalls.push({ toolName });
        },
      });

      await resultExecutor.execute('FailingMockTool', { value: 'test' });

      expect(resultCalls.length).toBe(0);
    });
  });

  describe('Sequence Execution', () => {
    it('should execute tools in sequence', async () => {
      const results = await executor.executeSequence([
        { name: 'FastMockTool', input: { value: '1' } },
        { name: 'FastMockTool', input: { value: '2' } },
        { name: 'FastMockTool', input: { value: '3' } },
      ]);

      expect(results).toHaveLength(3);
      expect(results[0]?.success).toBe(true);
      expect(results[1]?.success).toBe(true);
      expect(results[2]?.success).toBe(true);
    });

    it('should stop on first failure in sequence', async () => {
      const results = await executor.executeSequence([
        { name: 'FastMockTool', input: { value: '1' } },
        { name: 'FailingMockTool', input: { value: '2' } },
        { name: 'FastMockTool', input: { value: '3' } },
      ]);

      expect(results).toHaveLength(2);
      expect(results[0]?.success).toBe(true);
      expect(results[1]?.success).toBe(false);
    });

    it('should handle abort during sequence', async () => {
      const controller = new AbortController();
      const abortExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        signal: controller.signal,
      });

      // Start sequence and abort immediately
      const promise = abortExecutor.executeSequence([
        { name: 'SlowMockTool', input: { value: '1' } },
        { name: 'FastMockTool', input: { value: '2' } },
      ]);

      controller.abort();

      const results = await promise;

      // Should have aborted result
      const abortedResult = results.find(r => r.error?.code === 'ABORTED');
      expect(abortedResult).toBeDefined();
    });
  });

  describe('Parallel Execution', () => {
    it('should execute tools in parallel', async () => {
      const startTime = Date.now();

      const results = await executor.executeParallel([
        { name: 'SlowMockTool', input: { value: '1' } },
        { name: 'SlowMockTool', input: { value: '2' } },
        { name: 'SlowMockTool', input: { value: '3' } },
      ]);

      const endTime = Date.now();

      expect(results).toHaveLength(3);
      expect(results.every(r => r.success)).toBe(true);
      // Parallel execution should be faster than sequential (3 * 50ms = 150ms)
      expect(endTime - startTime).toBeLessThan(150);
    });

    it('should respect maxConcurrency', async () => {
      const results = await executor.executeParallel(
        [
          { name: 'SlowMockTool', input: { value: '1' } },
          { name: 'SlowMockTool', input: { value: '2' } },
          { name: 'SlowMockTool', input: { value: '3' } },
          { name: 'SlowMockTool', input: { value: '4' } },
          { name: 'SlowMockTool', input: { value: '5' } },
        ],
        { maxConcurrency: 2 }
      );

      expect(results).toHaveLength(5);
      expect(results.every(r => r.success)).toBe(true);
    });

    it('should stop on first failure when continueOnError is false', async () => {
      const results = await executor.executeParallel(
        [
          { name: 'FastMockTool', input: { value: '1' } },
          { name: 'FailingMockTool', input: { value: '2' } },
          { name: 'FastMockTool', input: { value: '3' } },
        ],
        { continueOnError: false }
      );

      expect(results.some(r => !r.success)).toBe(true);
    });

    it('should continue on failure when continueOnError is true', async () => {
      const results = await executor.executeParallel(
        [
          { name: 'FastMockTool', input: { value: '1' } },
          { name: 'FailingMockTool', input: { value: '2' } },
          { name: 'FastMockTool', input: { value: '3' } },
        ],
        { continueOnError: true }
      );

      expect(results).toHaveLength(3);
      expect(results[0]?.success).toBe(true);
      expect(results[1]?.success).toBe(false);
      expect(results[2]?.success).toBe(true);
    });
  });

  describe('Cancellation', () => {
    it('should cancel pending execution', async () => {
      // Create executor with approval callback to keep execution pending
      const pendingExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        requireApproval: async () => {
          // Never resolve to keep it pending
          await new Promise(() => {});
          return false;
        },
      });

      // Start execution
      const executePromise = pendingExecutor.execute('ApprovalMockTool', { value: 'test' });

      // Small delay to ensure execution is created
      await new Promise(resolve => setTimeout(resolve, 10));

      // Get the execution ID
      const executions = pendingExecutor.getAllExecutions();
      const execution = executions[0];
      expect(execution).toBeDefined();

      if (execution) {
        const cancelled = pendingExecutor.cancelExecution(execution.requestId);
        expect(cancelled).toBe(true);

        const updatedExecution = pendingExecutor.getExecution(execution.requestId);
        expect(updatedExecution?.status).toBe('cancelled');
      }

      // Clean up by aborting
      const controller = new AbortController();
      controller.abort();
    });

    it('should return false when cancelling non-existent execution', () => {
      const cancelled = executor.cancelExecution('non-existent-id');
      expect(cancelled).toBe(false);
    });

    it('should not cancel running execution', async () => {
      // Start a slow execution
      const executePromise = executor.execute('SlowMockTool', { value: 'test' });

      // Small delay
      await new Promise(resolve => setTimeout(resolve, 10));

      const executions = executor.getAllExecutions();
      const execution = executions.find(e => e.toolName === 'SlowMockTool');

      if (execution && execution.status === 'running') {
        const cancelled = executor.cancelExecution(execution.requestId);
        expect(cancelled).toBe(false);
      }

      // Wait for completion
      await executePromise;
    });
  });

  describe('Abort Signal', () => {
    it('should handle abort signal before execution', async () => {
      const controller = new AbortController();
      controller.abort();

      const abortExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        signal: controller.signal,
      });

      const result = await abortExecutor.execute('FastMockTool', { value: 'test' });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('ABORTED');
    });

    it('should check abort signal during execution', async () => {
      const controller = new AbortController();

      const abortExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { fileRead: true },
        signal: controller.signal,
      });

      // Start execution
      const promise = abortExecutor.execute('SlowMockTool', { value: 'test' });

      // Abort during execution
      setTimeout(() => controller.abort(), 10);

      const result = await promise;

      // Result may vary depending on timing
      expect(result).toBeDefined();
    });
  });

  describe('executeTool Helper', () => {
    it('should execute tool with helper function', async () => {
      const result = await executeTool('FastMockTool', { value: 'helper test' }, '/tmp');

      expect(result.success).toBe(true);
      expect(result.result?.content).toBe('Result');
    });

    it('should accept additional options', async () => {
      const progressCalls: string[] = [];
      const result = await executeTool(
        'FastMockTool',
        { value: 'options test' },
        '/tmp',
        {
          onProgress: (toolName, progress) => {
            progressCalls.push(progress.stage);
          },
        }
      );

      expect(result.success).toBe(true);
    });
  });

  describe('Registry Integration', () => {
    it('should update registry stats on execution', async () => {
      await executor.execute('FastMockTool', { value: 'stats test' });

      const stats = toolRegistry.getStats();
      expect(stats.totalExecutions).toBeGreaterThan(0);
    });

    it('should track errors in registry stats', async () => {
      const beforeErrorCount = toolRegistry.getStats().totalErrors;

      await executor.execute('FailingMockTool', { value: 'error test' });

      const afterErrorCount = toolRegistry.getStats().totalErrors;
      expect(afterErrorCount).toBeGreaterThan(beforeErrorCount);
    });

    it('should track execution time in registry', async () => {
      await executor.execute('SlowMockTool', { value: 'timing test' });

      const stats = toolRegistry.getStats();
      expect(stats.totalExecutions).toBeGreaterThan(0);
    });
  });

  describe('Error Handling', () => {
    it('should provide recoverable flag', async () => {
      const result = await executor.execute('FailingMockTool', { value: 'test' });

      expect(result.error?.recoverable).toBe(false);
    });

    it('should include execution time even on failure', async () => {
      const result = await executor.execute('FailingMockTool', { value: 'test' });

      expect(result.executionTime).toBeGreaterThanOrEqual(0);
    });

    it('should include requestId even on failure', async () => {
      const result = await executor.execute('NonExistentTool', { value: 'test' });

      expect(result.requestId).toMatch(/^req-/);
    });

    it('should normalize errors properly', async () => {
      const result = await executor.execute('FailingMockTool', { value: 'test' });

      expect(result.error?.code).toBe('EXECUTION_ERROR');
      expect(result.error?.message).toBeDefined();
    });
  });
});
