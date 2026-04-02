/**
 * mRoute Core - Tools System
 * Comprehensive tool system for file operations, search, web access, and more
 */

// ============================================
// Types
// ============================================
export type {
  ITool,
  ToolDefinition,
  ToolCategory,
  ToolExample,
  ToolInput,
  ToolOutput,
  ToolError,
  ToolContext,
  PermissionSet,
  ToolProgress,
  ToolProgressCallback,
  ToolResult,
  ToolResultType,
  // PermissionRequest excluded - use from @mroute/core/permissions
  PermissionResponse,
  DeferredTool,
  ToolSearchRequest,
  ToolSearchResponse,
  ToolStreamEvent,
  ToolStreamCallback,
  ToolApprovalRequest,
  ToolApprovalStatus,
  ToolRegistryEntry,
  ToolRegistryStats,
  ToolExecution,
} from './types.js';
export { DEFAULT_PERMISSIONS } from './types.js';

// ============================================
// Base Class
// ============================================
export { BaseTool, ToolBuilder, createTool } from './base.js';

// ============================================
// Registry
// ============================================
export { ToolRegistry, toolRegistry, registerTools, getOrCreateTool } from './registry.js';

// ============================================
// Executor
// ============================================
export { ToolExecutor, createToolExecutor, executeTool } from './executor.js';
export type { ToolExecutorOptions } from './executor.js';

// ============================================
// Tool Implementations
// ============================================
export { FileReadTool, FileEditTool, FileWriteTool } from './file-tools.js';
export { GlobTool, GrepTool } from './search-tools.js';
export type { GlobResult, GrepMatch } from './search-tools.js';
export { WebSearchTool, WebFetchTool } from './web-tools.js';
export type { WebSearchResult, WebFetchResult } from './web-tools.js';
export { BashTool, executeBash } from './bash-tool.js';
export type { BashResult } from './bash-tool.js';
export { AskUserQuestionTool, SkillTool, AgentTool } from './interactive-tools.js';
export type { AskUserQuestionResult, SkillResult, AgentResult } from './interactive-tools.js';
export { TaskCreateTool, TaskListTool, TaskUpdateTool, TaskStopTool } from './task-tools.js';
export type { TaskCreateResult, TaskInfo, TaskListResult, TaskUpdateResult, TaskStopResult } from './task-tools.js';
export { TodoWriteTool, NotebookEditTool } from './utility-tools.js';
export type { TodoItem, TodoWriteResult, NotebookCell, Notebook, NotebookEditResult } from './utility-tools.js';

// ============================================
// Registration
// ============================================
import { toolRegistry } from './registry.js';
import { FileReadTool, FileEditTool, FileWriteTool } from './file-tools.js';
import { GlobTool, GrepTool } from './search-tools.js';
import { WebSearchTool, WebFetchTool } from './web-tools.js';
import { BashTool } from './bash-tool.js';
import { AskUserQuestionTool, SkillTool, AgentTool } from './interactive-tools.js';
import { TaskCreateTool, TaskListTool, TaskUpdateTool, TaskStopTool } from './task-tools.js';
import { TodoWriteTool, NotebookEditTool } from './utility-tools.js';

// Register all standard tools
export function registerStandardTools(): void {
  // File tools
  toolRegistry.register(new FileReadTool());
  toolRegistry.register(new FileEditTool());
  toolRegistry.register(new FileWriteTool());

  // Search tools
  toolRegistry.register(new GlobTool());
  toolRegistry.register(new GrepTool());

  // Web tools
  toolRegistry.register(new WebSearchTool());
  toolRegistry.register(new WebFetchTool());

  // System tools
  toolRegistry.register(new BashTool());

  // Interactive tools
  toolRegistry.register(new AskUserQuestionTool());
  toolRegistry.register(new SkillTool());
  toolRegistry.register(new AgentTool());

  // Task tools
  toolRegistry.register(new TaskCreateTool());
  toolRegistry.register(new TaskListTool());
  toolRegistry.register(new TaskUpdateTool());
  toolRegistry.register(new TaskStopTool());

  // Utility tools
  toolRegistry.register(new TodoWriteTool());
  toolRegistry.register(new NotebookEditTool());
}

// Auto-register on import (can be disabled if needed)
let _toolsRegistered = false;
export function ensureToolsRegistered(): void {
  if (!_toolsRegistered) {
    registerStandardTools();
    _toolsRegistered = true;
  }
}
