/**
 * MCP Server Test API - POST /api/mcp/servers/:id/test
 * Perform a health check on an MCP server
 */

import { healthCheckMCPServer, getMCPClient } from '~/server/utils/mcp';

export default defineEventHandler(async (event) => {
  try {
    const serverId = getRouterParam(event, 'id');

    if (!serverId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Server ID is required',
      });
    }

    const client = getMCPClient();

    // Check if server is connected first
    if (!client.isServerConnected(serverId)) {
      throw createError({
        statusCode: 503,
        statusMessage: `Server ${serverId} is not connected`,
      });
    }

    // Perform health check
    const healthy = await healthCheckMCPServer(serverId);

    return {
      success: true,
      healthy,
      serverId,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    throw createError({
      statusCode: error instanceof Error && 'statusCode' in error
        ? (error as { statusCode: number }).statusCode
        : 500,
      statusMessage: `Health check failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
