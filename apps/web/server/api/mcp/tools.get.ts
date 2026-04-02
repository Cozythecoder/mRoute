/**
 * MCP Tools API - GET /api/mcp/tools
 * List all available tools from all connected MCP servers
 */

import { listAllMCPTools, getMCPClient } from '~/server/utils/mcp';

export default defineEventHandler(async () => {
  try {
    const client = getMCPClient();

    // Get all connected server statuses
    const serverStatuses = client.getAllServerStatuses();
    const connectedServers = serverStatuses.filter(s => s.connected);

    if (connectedServers.length === 0) {
      return {
        success: true,
        tools: [],
        servers: [],
        message: 'No MCP servers connected. Connect to a server to see available tools.',
      };
    }

    // Fetch tools from all connected servers
    const tools = await listAllMCPTools();

    return {
      success: true,
      tools,
      servers: connectedServers.map(s => ({
        id: s.id,
        connected: s.connected,
        healthy: s.healthy,
        capabilities: s.capabilities,
      })),
      total: tools.length,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to list MCP tools: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
