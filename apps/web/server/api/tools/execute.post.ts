/**
 * Tool Execution API Endpoint
 * POST /api/tools/execute
 * Execute a specific tool with the provided input
 * Now with activity tracking
 */

import type { ToolOutput, PermissionSet } from '@mroute/core';
import { getActivityStore } from '../../utils/activity';

const activityStore = getActivityStore();

// Permission configuration
const getDefaultPermissions = (allowDestructive = false): PermissionSet => ({
  fileRead: true,
  fileWrite: allowDestructive,
  fileEdit: allowDestructive,
  commandExecute: allowDestructive,
  dangerousCommands: false, // Never allow dangerous commands by default
  webAccess: true,
  webSearch: true,
  spawnAgent: true,
  useSkill: true,
  manageTasks: true,
});

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  // Validate request body
  if (!body || typeof body !== 'object') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Request body is required',
    });
  }

  const { tool: toolName, input, options } = body;

  if (!toolName || typeof toolName !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Tool name is required',
    });
  }

  const startTime = Date.now();

  try {
    // Dynamic import to avoid top-level await issues
    const { toolRegistry, createToolExecutor, ensureToolsRegistered, DEFAULT_PERMISSIONS } = await import('@mroute/core') as any;

    // Ensure tools are registered
    ensureToolsRegistered();

    // Check if tool exists
    const tool = toolRegistry.get(toolName);
    if (!tool) {
      throw createError({
        statusCode: 404,
        statusMessage: `Tool "${toolName}" not found. Available tools: ${toolRegistry.getAllDefinitions().map((d: any) => d.name).join(', ')}`,
      });
    }

    // Get workspace root - use provided or default to project root
    const workspaceRoot = options?.workspaceRoot || process.cwd();

    // Build permissions based on request
    const allowDestructive = options?.allowDestructive === true;
    const permissions: PermissionSet = {
      ...DEFAULT_PERMISSIONS,
      ...getDefaultPermissions(allowDestructive),
      ...options?.permissions,
    };

    // Track approval status
    let approvalStatus = 'not_required';

    // Create executor with permissions and approval handling
    const executor = createToolExecutor({
      workspaceRoot,
      permissions,
      userId: options?.userId,
      sessionId: options?.sessionId,
      requireApproval: tool.definition.requiresApproval || tool.definition.dangerous
        ? async (request: any) => {
            approvalStatus = 'pending';

            // In production, this would show an approval UI and wait
            // For now, auto-approve if allowDestructive is true, otherwise deny dangerous tools
            if (tool.definition.dangerous && !allowDestructive) {
              approvalStatus = 'denied';
              return false;
            }

            approvalStatus = 'approved';
            return true;
          }
        : undefined,
      onProgress: (toolName: string, progress: any) => {
        // In production, this could stream progress via WebSocket or SSE
        console.log(`[${toolName}] ${progress.stage}: ${progress.message}${progress.percent !== undefined ? ` (${progress.percent}%)` : ''}`);
      },
      signal: options?.timeout ? AbortSignal.timeout(options.timeout) : undefined,
    });

    // Execute the tool
    const result: ToolOutput = await executor.execute(toolName, input || {});
    const executionTime = Date.now() - startTime;

    // Log activity
    activityStore.add(
      result.success ? 'tool_call' : 'tool_result',
      result.success ? 'success' : 'error',
      `Tool ${toolName} executed${result.success ? '' : ' with error'}`,
      {
        toolName,
        toolArgs: input,
        toolResult: result.result,
        duration: executionTime,
      }
    );

    // Format response
    return {
      success: result.success,
      data: result.result,
      error: result.error,
      executionTime: result.executionTime,
      requestId: result.requestId,
      metadata: {
        toolName: tool.definition.name,
        category: tool.definition.category,
        requiresApproval: tool.definition.requiresApproval,
        dangerous: tool.definition.dangerous,
        approvalStatus,
      },
    };

  } catch (error) {
    const executionTime = Date.now() - startTime;

    // Log error
    activityStore.add('tool_call', 'error', `Tool ${toolName} execution failed`, {
      toolName,
      toolArgs: input,
      error: error instanceof Error ? error.message : String(error),
      duration: executionTime,
    });

    // Handle specific error types
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error; // Already a createError
    }

    const errorMessage = error instanceof Error ? error.message : String(error);

    throw createError({
      statusCode: 500,
      statusMessage: `Tool execution failed: ${errorMessage}`,
    });
  }
});
