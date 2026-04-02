/**
 * mRoute Core - Tools System Types
 * Type definitions for the comprehensive tool system
 */

import type { z } from 'zod';

// ============================================
// Core Tool Types
// ============================================

export type ToolCategory =
  | 'file'
  | 'search'
  | 'web'
  | 'agent'
  | 'task'
  | 'memory'
  | 'system';

export interface ToolDefinition {
  name: string;
  description: string;
  category: ToolCategory;
  inputSchema: z.ZodType<any>;
  outputSchema?: z.ZodType<any>;
  requiresApproval: boolean;
  dangerous: boolean;
  deprecated?: boolean;
  experimental?: boolean;
  examples?: ToolExample[];
  aliases?: string[];
}

export interface ToolExample {
  name: string;
  input: unknown;
  description?: string;
}

// ============================================
// Tool Input/Output Types
// ============================================

export interface ToolInput<T = unknown> {
  name: string;
  input: T;
  requestId: string;
  userId?: string;
  sessionId?: string;
}

export interface ToolOutput<T = unknown> {
  success: boolean;
  result?: T;
  error?: ToolError;
  executionTime: number;
  requestId: string;
}

export interface ToolError {
  code: string;
  message: string;
  details?: unknown;
  recoverable: boolean;
  stack?: string;
}

// ============================================
// Tool Execution Context
// ============================================

export interface ToolContext {
  requestId: string;
  userId?: string;
  sessionId?: string;
  workspaceRoot: string;
  permissions: PermissionSet;
  signal?: AbortSignal;
  onProgress?: (progress: ToolProgress) => void;
  onPartialResult?: (result: unknown) => void;
}

export interface PermissionSet {
  fileRead: boolean;
  fileWrite: boolean;
  fileEdit: boolean;
  commandExecute: boolean;
  dangerousCommands: boolean;  // For destructive operations like rm -rf, git push, etc.
  webAccess: boolean;
  webSearch: boolean;
  spawnAgent: boolean;
  useSkill: boolean;
  manageTasks: boolean;
}

export const DEFAULT_PERMISSIONS: PermissionSet = {
  fileRead: true,
  fileWrite: false,    // Requires approval by default
  fileEdit: false,     // Requires approval by default
  commandExecute: false,
  dangerousCommands: false,
  webAccess: true,
  webSearch: true,
  spawnAgent: true,
  useSkill: true,
  manageTasks: true,
};

// ============================================
// Progress Types
// ============================================

export interface ToolProgress {
  stage: string;
  message: string;
  percent?: number;
  partial?: unknown;
  metadata?: Record<string, unknown>;
}

export type ToolProgressCallback = (progress: ToolProgress) => void;

// ============================================
// Tool Result Types
// ============================================

export type ToolResultType =
  | 'text'
  | 'json'
  | 'file'
  | 'file_list'
  | 'search_results'
  | 'web_content'
  | 'stream'
  | 'confirmation'
  | 'error'
  | 'task_created'
  | 'task_updated'
  | 'notebook_edit';

export interface ToolResult {
  type: ToolResultType;
  content: unknown;
  metadata?: Record<string, unknown>;
}

// ============================================
// Tool Interface
// ============================================

export interface ITool {
  readonly definition: ToolDefinition;
  execute(input: unknown, context: ToolContext): Promise<ToolOutput>;
  validate(input: unknown): { valid: boolean; errors?: string[] };
  getInputSchema(): z.ZodType<any>;
}

// ============================================
// Permission Request Types
// ============================================

export interface PermissionRequest {
  toolName: string;
  action: string;
  resource: string;
  reason: string;
  requestId: string;
  timestamp: Date;
}

export interface PermissionResponse {
  granted: boolean;
  temporary?: boolean;
  duration?: number; // seconds for temporary grant
  requestId: string;
}

// ============================================
// Deferred Tool Types (for web search)
// ============================================

export interface DeferredTool {
  id: string;
  name: string;
  description: string;
  category: string;
  requiresApproval: boolean;
}

export interface ToolSearchRequest {
  query: string;
  category?: string;
  limit?: number;
}

export interface ToolSearchResponse {
  tools: DeferredTool[];
  total: number;
}

// ============================================
// Tool Streaming Types
// ============================================

export interface ToolStreamEvent {
  type: 'progress' | 'partial' | 'complete' | 'error';
  data: unknown;
  timestamp: number;
}

export type ToolStreamCallback = (event: ToolStreamEvent) => void;

// ============================================
// Tool Approval Types
// ============================================

export interface ToolApprovalRequest {
  toolName: string;
  input: unknown;
  preview?: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  requestId: string;
}

export type ToolApprovalStatus = 'pending' | 'approved' | 'denied' | 'expired';

// ============================================
// Tool Registry Types
// ============================================

export interface ToolRegistryEntry {
  definition: ToolDefinition;
  factory: () => ITool;
  instance?: ITool;
  metadata: {
    registeredAt: Date;
    executionCount: number;
    errorCount: number;
    averageExecutionTime: number;
  };
}

export interface ToolRegistryStats {
  totalTools: number;
  byCategory: Record<ToolCategory, number>;
  totalExecutions: number;
  totalErrors: number;
}

// ============================================
// Tool Execution Types
// ============================================

export interface ToolExecution {
  id: string;
  toolName: string;
  input: unknown;
  output?: unknown;
  error?: ToolError;
  status: 'pending' | 'running' | 'completed' | 'failed';
  startedAt: Date;
  completedAt?: Date;
  executionTime?: number;
}
