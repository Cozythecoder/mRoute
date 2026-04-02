/**
 * MCP Server Connect API - POST /api/mcp/servers/:id/connect
 * Connect to an MCP server using its stored configuration
 */

import { connectMCPServer } from '~/server/utils/mcp';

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

    const status = await connectMCPServer(storage, serverId);

    return {
      success: true,
      status,
    };
  } catch (error) {
    throw createError({
      statusCode: error instanceof Error && error.message.includes('not found')
        ? 404
        : 500,
      statusMessage: `Failed to connect to MCP server: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
