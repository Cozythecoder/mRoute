/**
 * mRoute Core - Tool Executor
 * Central executor for running tools with approval, progress, and error handling
 */

import type {
  ITool,
  ToolContext,
  ToolInput,
  ToolOutput,
  ToolApprovalRequest,
  ToolApprovalStatus,
  PermissionSet,
  ToolProgress,
  ToolResult,
} from './types.js';
import { DEFAULT_PERMISSIONS } from './types.js';
import { toolRegistry } from './registry.js';

export interface ToolExecutorOptions {
  workspaceRoot: string;
  permissions?: Partial<PermissionSet>;
  requireApproval?: (request: ToolApprovalRequest) => Promise<boolean>;
  onProgress?: (toolName: string, progress: ToolProgress) => void;
  onResult?: (toolName: string, result: ToolResult) => void;
  signal?: AbortSignal;
  userId?: string;
  sessionId?: string;
}

export interface ToolExecution {
  toolName: string;
  input: unknown;
  status: 'pending' | 'running' | 'waiting_approval' | 'completed' | 'failed' | 'cancelled';
  output?: ToolOutput;
  approvalStatus?: ToolApprovalStatus;
  requestId: string;
  startTime: number;
  endTime?: number;
}

export class ToolExecutor {
  private executions = new Map<string, ToolExecution>();
  private options: ToolExecutorOptions;

  constructor(options: ToolExecutorOptions) {
    this.options = options;
  }

  // Execute a tool
  async execute(toolName: string, input: unknown): Promise<ToolOutput> {
    const requestId = this.generateRequestId();
    const startTime = Date.now();

    // Get the tool
    const tool = toolRegistry.get(toolName);
    if (!tool) {
      return {
        success: false,
        error: {
          code: 'TOOL_NOT_FOUND',
          message: `Tool "${toolName}" not found`,
          recoverable: false,
        },
        executionTime: 0,
        requestId,
      };
    }

    // Create execution record
    const execution: ToolExecution = {
      toolName,
      input,
      status: 'pending',
      requestId,
      startTime,
    };
    this.executions.set(requestId, execution);

    // Check if approval is required
    if (tool.definition.requiresApproval) {
      execution.status = 'waiting_approval';
      execution.approvalStatus = 'pending';

      const approved = await this.requestApproval(tool, input, requestId);
      if (!approved) {
        execution.status = 'failed';
        execution.endTime = Date.now();
        execution.output = {
          success: false,
          error: {
            code: 'APPROVAL_DENIED',
            message: `Tool "${toolName}" was not approved`,
            recoverable: true,
          },
          executionTime: Date.now() - startTime,
          requestId,
        };
        return execution.output;
      }

      execution.approvalStatus = 'approved';
    }

    // Build context
    const permissions = { ...DEFAULT_PERMISSIONS, ...this.options.permissions };
    const context: ToolContext = {
      requestId,
      userId: this.options.userId,
      sessionId: this.options.sessionId,
      workspaceRoot: this.options.workspaceRoot,
      permissions,
      signal: this.options.signal,
      onProgress: (progress) => {
        this.options.onProgress?.(toolName, progress);
      },
    };

    // Execute the tool
    execution.status = 'running';

    try {
      const output = await tool.execute(input, context);
      execution.output = output;
      execution.status = output.success ? 'completed' : 'failed';
      execution.endTime = Date.now();

      // Update registry stats
      toolRegistry.recordExecution(toolName, output.executionTime, !output.success);

      // Call result callback
      if (output.success && output.result) {
        this.options.onResult?.(toolName, output.result as ToolResult);
      }

      return output;
    } catch (error) {
      const failedOutput: ToolOutput = {
        success: false,
        error: {
          code: 'EXECUTION_ERROR',
          message: error instanceof Error ? error.message : String(error),
          recoverable: false,
        },
        executionTime: Date.now() - startTime,
        requestId,
      };

      execution.output = failedOutput;
      execution.status = 'failed';
      execution.endTime = Date.now();

      toolRegistry.recordExecution(toolName, failedOutput.executionTime, true);

      return failedOutput;
    }
  }

  // Execute multiple tools in sequence
  async executeSequence(tools: Array<{ name: string; input: unknown }>): Promise<ToolOutput[]> {
    const results: ToolOutput[] = [];

    for (const { name, input } of tools) {
      // Check if we should abort
      if (this.options.signal?.aborted) {
        results.push({
          success: false,
          error: {
            code: 'ABORTED',
            message: 'Execution was aborted',
            recoverable: false,
          },
          executionTime: 0,
          requestId: this.generateRequestId(),
        });
        break;
      }

      const result = await this.execute(name, input);
      results.push(result);

      // Stop on failure
      if (!result.success) {
        break;
      }
    }

    return results;
  }

  // Execute multiple tools in parallel
  async executeParallel(
    tools: Array<{ name: string; input: unknown }>,
    options?: { continueOnError?: boolean; maxConcurrency?: number }
  ): Promise<ToolOutput[]> {
    const { continueOnError = false, maxConcurrency = 5 } = options || {};

    const executeChunk = async (chunk: Array<{ name: string; input: unknown }>): Promise<ToolOutput[]> => {
      const promises = chunk.map(({ name, input }) => this.execute(name, input));
      return Promise.all(promises);
    };

    const results: ToolOutput[] = [];

    // Process in chunks for concurrency control
    for (let i = 0; i < tools.length; i += maxConcurrency) {
      const chunk = tools.slice(i, i + maxConcurrency);
      const chunkResults = await executeChunk(chunk);
      results.push(...chunkResults);

      // Check for failures
      if (!continueOnError && chunkResults.some(r => !r.success)) {
        break;
      }

      // Check for abort
      if (this.options.signal?.aborted) {
        break;
      }
    }

    return results;
  }

  // Get execution status
  getExecution(requestId: string): ToolExecution | undefined {
    return this.executions.get(requestId);
  }

  // Get all executions
  getAllExecutions(): ToolExecution[] {
    return Array.from(this.executions.values());
  }

  // Cancel an execution
  cancelExecution(requestId: string): boolean {
    const execution = this.executions.get(requestId);
    if (!execution) {
      return false;
    }

    if (execution.status === 'pending' || execution.status === 'waiting_approval') {
      execution.status = 'cancelled';
      execution.endTime = Date.now();
      execution.output = {
        success: false,
        error: {
          code: 'CANCELLED',
          message: 'Execution was cancelled',
          recoverable: true,
        },
        executionTime: 0,
        requestId,
      };
      return true;
    }

    return false;
  }

  // Request approval for a tool
  private async requestApproval(
    tool: ITool,
    input: unknown,
    requestId: string
  ): Promise<boolean> {
    if (!this.options.requireApproval) {
      // Default: auto-approve
      return true;
    }

    const def = tool.definition;

    // Build approval request
    const request: ToolApprovalRequest = {
      toolName: def.name,
      input,
      riskLevel: def.dangerous ? 'high' : def.requiresApproval ? 'medium' : 'low',
      requestId,
    };

    // Generate preview for file operations
    if (def.category === 'file' && input && typeof input === 'object') {
      const inputObj = input as Record<string, unknown>;
      if (inputObj.path) {
        request.preview = `File: ${inputObj.path}`;
      }
      if (def.name.includes('Edit') && inputObj.oldString && inputObj.newString) {
        request.preview = `File: ${inputObj.path}\n--- ${String(inputObj.oldString).substring(0, 100)}...\n+++ ${String(inputObj.newString).substring(0, 100)}...`;
      }
    }

    return this.options.requireApproval(request);
  }

  // Generate unique request ID
  private generateRequestId(): string {
    return `req-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  }
}

// Factory function to create executor
export function createToolExecutor(options: ToolExecutorOptions): ToolExecutor {
  return new ToolExecutor(options);
}

// Quick execute helper
export async function executeTool(
  toolName: string,
  input: unknown,
  workspaceRoot: string,
  options?: Partial<ToolExecutorOptions>
): Promise<ToolOutput> {
  const executor = createToolExecutor({
    workspaceRoot,
    ...options,
  });
  return executor.execute(toolName, input);
}
