/**
 * MCP Server Disconnect API - POST /api/mcp/servers/:id/disconnect
 * Disconnect from an MCP server
 */

import { disconnectMCPServer } from '~/server/utils/mcp';

export default defineEventHandler(async (event) => {
  try {
    const serverId = getRouterParam(event, 'id');

    if (!serverId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Server ID is required',
      });
    }

    await disconnectMCPServer(serverId);

    return {
      success: true,
      message: `Disconnected from server ${serverId}`,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to disconnect from MCP server: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
