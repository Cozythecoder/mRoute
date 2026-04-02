/**
 * MCP Tool Execute API - POST /api/mcp/tools/:name/execute
 * Execute an MCP tool with the provided arguments
 */

import { executeMCPTool, getMCPClient } from '~/server/utils/mcp';

export default defineEventHandler(async (event) => {
  try {
    const toolName = getRouterParam(event, 'name');
    const body = await readBody(event);

    if (!toolName) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Tool name is required',
      });
    }

    // Get server ID from body or find it from connected servers
    let serverId = body.serverId;

    if (!serverId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Server ID is required in request body',
      });
    }

    const client = getMCPClient();

    // Verify server is connected
    if (!client.isServerConnected(serverId)) {
      throw createError({
        statusCode: 503,
        statusMessage: `Server ${serverId} is not connected`,
      });
    }

    // Execute the tool with arguments
    const args = body.arguments || {};
    const result = await executeMCPTool(serverId, toolName, args);

    return {
      success: !result.isError,
      result,
      serverId,
      toolName,
      executedAt: new Date().toISOString(),
    };
  } catch (error) {
    throw createError({
      statusCode: error instanceof Error && 'statusCode' in error
        ? (error as { statusCode: number }).statusCode
        : 500,
      statusMessage: `Tool execution failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
