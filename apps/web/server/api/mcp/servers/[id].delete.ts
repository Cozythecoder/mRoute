/**
 * MCP Server API - DELETE /api/mcp/servers/:id
 * Remove an MCP server configuration
 */

import { removeMCPServer, disconnectMCPServer } from '~/server/utils/mcp';

export default defineEventHandler(async (event) => {
  try {
    const storage = useStorage();
    const serverId = getRouterParam(event, 'id');

    if (!serverId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Server ID is required',
      });
    }

    // Disconnect first if connected
    try {
      await disconnectMCPServer(serverId);
    } catch {
      // Ignore disconnect errors - server might not be connected
    }

    // Remove configuration
    const removed = await removeMCPServer(storage, serverId);

    if (!removed) {
      throw createError({
        statusCode: 404,
        statusMessage: `Server not found: ${serverId}`,
      });
    }

    return {
      success: true,
      message: `Server ${serverId} removed successfully`,
    };
  } catch (error) {
    if (error instanceof Error && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to remove MCP server: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
