/**
 * mRoute Core - Tool Base Class
 * Abstract base class for all tools with common functionality
 */

import { z } from 'zod';
import type {
  ITool,
  ToolDefinition,
  ToolInput,
  ToolOutput,
  ToolContext,
  ToolError,
  ToolProgress,
  ToolResult,
  ToolExample,
} from './types.js';

export abstract class BaseTool implements ITool {
  abstract readonly definition: ToolDefinition;

  // Schema validation
  validate(input: unknown): { valid: boolean; errors?: string[] } {
    const result = this.definition.inputSchema.safeParse(input);
    if (result.success) {
      return { valid: true };
    }
    return {
      valid: false,
      errors: result.error.errors.map(e => `${e.path.join('.')}: ${e.message}`),
    };
  }

  getInputSchema(): z.ZodType<any> {
    return this.definition.inputSchema;
  }

  // Main execution method with validation and error handling
  async execute(input: unknown, context: ToolContext): Promise<ToolOutput> {
    const startTime = Date.now();

    try {
      // Validate input
      const validation = this.validate(input);
      if (!validation.valid) {
        return {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: `Invalid input: ${validation.errors?.join(', ')}`,
            details: validation.errors,
            recoverable: true,
          },
          executionTime: Date.now() - startTime,
          requestId: context.requestId,
        };
      }

      // Check abort signal
      if (context.signal?.aborted) {
        return {
          success: false,
          error: {
            code: 'ABORTED',
            message: 'Tool execution was aborted',
            recoverable: true,
          },
          executionTime: Date.now() - startTime,
          requestId: context.requestId,
        };
      }

      // Execute the tool
      const result = await this.doExecute(input, context);

      return {
        success: true,
        result,
        executionTime: Date.now() - startTime,
        requestId: context.requestId,
      };
    } catch (error) {
      const toolError = this.normalizeError(error);
      return {
        success: false,
        error: toolError,
        executionTime: Date.now() - startTime,
        requestId: context.requestId,
      };
    }
  }

  // Abstract method for actual tool implementation
  protected abstract doExecute(input: unknown, context: ToolContext): Promise<unknown>;

  // Helper methods for progress reporting
  protected reportProgress(
    context: ToolContext,
    stage: string,
    message: string,
    percent?: number,
    partial?: unknown,
    metadata?: Record<string, unknown>
  ): void {
    if (context.onProgress) {
      context.onProgress({
        stage,
        message,
        percent,
        partial,
        metadata,
      });
    }
  }

  // Helper to normalize errors
  protected normalizeError(error: unknown): ToolError {
    if (error instanceof Error) {
      // Check for specific error types
      if (error.message.includes('ENOENT')) {
        return {
          code: 'FILE_NOT_FOUND',
          message: `File not found: ${error.message}`,
          recoverable: false,
        };
      }
      if (error.message.includes('EACCES') || error.message.includes('EPERM')) {
        return {
          code: 'PERMISSION_DENIED',
          message: `Permission denied: ${error.message}`,
          recoverable: false,
        };
      }
      if (error.message.includes('ENOTDIR')) {
        return {
          code: 'NOT_A_DIRECTORY',
          message: `Not a directory: ${error.message}`,
          recoverable: false,
        };
      }
      return {
        code: 'EXECUTION_ERROR',
        message: error.message,
        stack: error.stack,
        recoverable: false,
      };
    }
    return {
      code: 'UNKNOWN_ERROR',
      message: String(error),
      recoverable: false,
    };
  }

  // Helper to check file permissions
  protected checkFilePermission(context: ToolContext, action: 'read' | 'write' | 'edit', filePath: string): boolean {
    switch (action) {
      case 'read':
        return context.permissions.fileRead;
      case 'write':
        return context.permissions.fileWrite;
      case 'edit':
        return context.permissions.fileEdit;
      default:
        return false;
    }
  }

  // Helper to ensure path is within workspace
  protected async sanitizePath(context: ToolContext, filePath: string): Promise<string> {
    const path = await import('node:path');
    const { resolve, normalize, isAbsolute } = path;

    // If relative, resolve against workspace root
    const absolutePath = isAbsolute(filePath)
      ? normalize(filePath)
      : resolve(context.workspaceRoot, filePath);

    // Ensure path is within workspace root (prevent path traversal)
    const resolvedRoot = resolve(context.workspaceRoot);
    if (!absolutePath.startsWith(resolvedRoot)) {
      throw new Error(`Path ${filePath} is outside workspace root`);
    }

    return absolutePath;
  }

  // Helper to create success result
  protected createResult(type: string, content: unknown, metadata?: Record<string, unknown>): ToolResult {
    return {
      type: type as any,
      content,
      metadata,
    };
  }
}

// ============================================
// Tool Builder for easier tool creation
// ============================================

export class ToolBuilder {
  private definition: Partial<ToolDefinition> = {
    requiresApproval: false,
    dangerous: false,
    category: 'system',
  };

  private executeFn?: (input: unknown, context: ToolContext) => Promise<unknown>;

  name(name: string): this {
    this.definition.name = name;
    return this;
  }

  description(description: string): this {
    this.definition.description = description;
    return this;
  }

  category(category: ToolDefinition['category']): this {
    this.definition.category = category;
    return this;
  }

  inputSchema<T extends z.ZodType<any>>(schema: T): this {
    this.definition.inputSchema = schema;
    return this;
  }

  outputSchema<T extends z.ZodType<any>>(schema: T): this {
    this.definition.outputSchema = schema;
    return this;
  }

  requiresApproval(): this {
    this.definition.requiresApproval = true;
    return this;
  }

  dangerous(): this {
    this.definition.dangerous = true;
    this.definition.requiresApproval = true;
    return this;
  }

  deprecated(): this {
    this.definition.deprecated = true;
    return this;
  }

  experimental(): this {
    this.definition.experimental = true;
    return this;
  }

  examples(examples: ToolExample[]): this {
    this.definition.examples = examples;
    return this;
  }

  aliases(aliases: string[]): this {
    this.definition.aliases = aliases;
    return this;
  }

  execute(fn: (input: unknown, context: ToolContext) => Promise<unknown>): this {
    this.executeFn = fn;
    return this;
  }

  build(): ToolDefinition & { execute: (input: unknown, context: ToolContext) => Promise<unknown> } {
    if (!this.definition.name || !this.definition.description || !this.definition.inputSchema) {
      throw new Error('Tool must have name, description, and inputSchema');
    }
    if (!this.executeFn) {
      throw new Error('Tool must have an execute function');
    }

    return {
      ...this.definition as ToolDefinition,
      execute: this.executeFn,
    };
  }
}

// Helper function to create a new tool builder
export function createTool(): ToolBuilder {
  return new ToolBuilder();
}
